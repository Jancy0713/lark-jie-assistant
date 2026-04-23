const path = require('node:path');

function createAssistantService(deps) {
  const {
    config,
    execFileAsync,
    runHermesPrompt,
    parseHermesJsonObject,
    normalizeStringArray,
    buildTitleFromText,
    createRecordId,
    appendItem,
    listItems,
    updateItems,
    readState,
    writeState,
    sendTextToChat,
    getCurrentTimeParts,
  } = deps;

  async function saveStructuredItem({ category, text, message }) {
    const content = String(text || '').trim();
    if (!content) {
      return '内容为空，未保存。';
    }

    const item = createStructuredItem({ category, content, message });
    appendItem(item);

    if (category === 'notes') {
      return enrichSavedNote(item);
    }

    return [`已保存到 ${category}。`, `ID: ${item.id}`, `标题: ${item.title}`].join('\n');
  }

  function formatListReply(items, label) {
    if (items.length === 0) {
      if (label === 'ideas') {
        return '当前还没有已记录的灵感。';
      }

      if (label === 'todos') {
        return '当前还没有已记录的待办。';
      }

      return `当前没有可用的 ${label}。`;
    }

    return items
      .slice(-20)
      .map((item) => `- [${item.id}] ${item.title}：${item.summary}`)
      .join('\n');
  }

  function archiveItem(chatId, keyword) {
    const matched = listItems({ chatId, status: 'active' }).find((item) => {
      const haystack = `${item.id} ${item.title} ${item.summary}`.toLowerCase();
      return haystack.includes(String(keyword).trim().toLowerCase());
    });

    if (!matched) {
      return `未找到可归档项：${keyword}`;
    }

    updateItems((item) => {
      if (item.id !== matched.id) {
        return item;
      }

      return {
        ...item,
        status: 'archived',
        archived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    });

    return ['Archived:', `- [${matched.id}] ${matched.title}`, `摘要：${matched.summary}`].join(
      '\n'
    );
  }

  async function generateDailyReport() {
    const scriptPath = path.resolve(__dirname, '..', '..', 'scripts', 'generate-daily-report.js');
    const { stdout } = await execFileAsync('node', [scriptPath], {
      timeout: config.hermes.timeoutMs,
      maxBuffer: 1024 * 1024,
    });

    const report = String(stdout || '').trim();
    if (!report) {
      return '今日暂无可汇报的数据。';
    }

    return report;
  }

  function bindDailyReportChat(chatId) {
    const state = readState();
    if (state.daily_report_chat_id === chatId) {
      return;
    }

    state.daily_report_chat_id = chatId;
    writeState(state);
    console.log('[Assistant] bound daily report chat:', chatId);
  }

  function startDailyReportScheduler() {
    console.log(
      `[Assistant] daily report schedule: ${String(config.assistant.dailyReportHour).padStart(
        2,
        '0'
      )}:${String(config.assistant.dailyReportMinute).padStart(2, '0')} ${
        config.assistant.timezone
      }`
    );

    runDailyReportSchedulerTick().catch((error) => {
      console.error('[Assistant] initial daily report tick failed:', error);
    });

    setInterval(() => {
      runDailyReportSchedulerTick().catch((error) => {
        console.error('[Assistant] daily report tick failed:', error);
      });
    }, 60 * 1000);
  }

  async function runDailyReportSchedulerTick() {
    const state = readState();
    const chatId = state.daily_report_chat_id;
    if (!chatId) {
      return;
    }

    const nowParts = getCurrentTimeParts(config.assistant.timezone);
    const targetDate = nowParts.dateKey;
    const shouldSendNow =
      nowParts.hour === config.assistant.dailyReportHour &&
      nowParts.minute === config.assistant.dailyReportMinute;

    if (!shouldSendNow || state.last_daily_report_date === targetDate) {
      return;
    }

    const report = await generateDailyReport();
    await sendTextToChat(chatId, `早上好，以下是今天的固定汇报。\n\n${report}`);

    state.last_daily_report_date = targetDate;
    state.last_daily_report_sent_at = new Date().toISOString();
    writeState(state);
    console.log('[Assistant] daily report sent:', {
      chat_id: chatId,
      date: targetDate,
    });
  }

  function createStructuredItem({ category, content, message }) {
    const now = new Date().toISOString();

    return {
      id: createRecordId(category),
      created_at: now,
      updated_at: now,
      category,
      status: 'active',
      title: buildTitleFromText(content),
      summary: content,
      content,
      chat_id: message.chat_id,
      source: 'feishu',
    };
  }

  async function enrichSavedNote(item) {
    try {
      const enrichment = await generateNoteEnrichment(item.content);
      if (!enrichment) {
        return formatNoteSaveReply(item);
      }

      const updatedItem = {
        ...item,
        title: buildTitleFromText(enrichment.summary || item.title),
        summary: enrichment.summary || item.summary,
        updated_at: new Date().toISOString(),
        ai_summary: enrichment.summary || '',
        extracted_todos: enrichment.todos,
        extracted_ideas: enrichment.ideas,
        enrichment_status: 'completed',
        enrichment_model: 'hermes',
        enrichment_updated_at: new Date().toISOString(),
      };

      updateItems((existing) => {
        if (existing.id !== item.id) {
          return existing;
        }

        return updatedItem;
      });

      return formatNoteSaveReply(updatedItem);
    } catch (error) {
      console.error('[Hermes] note enrichment failed:', error);

      updateItems((existing) => {
        if (existing.id !== item.id) {
          return existing;
        }

        return {
          ...existing,
          updated_at: new Date().toISOString(),
          enrichment_status: 'failed',
          enrichment_error: String(error.message || error),
          enrichment_updated_at: new Date().toISOString(),
        };
      });

      return [formatNoteSaveReply(item), '', '补充提炼暂时失败，已保留原文，可稍后再处理。'].join(
        '\n'
      );
    }
  }

  async function generateNoteEnrichment(content) {
    const prompt = [
      '你是一个个人助理系统里的轻量提炼器。',
      '请基于用户的一段 note 原文，提取最有保存价值的信息。',
      '只输出 JSON，不要输出代码块，不要附加解释。',
      'JSON 结构必须为：',
      '{"summary":"","todos":[""],"ideas":[""]}',
      '要求：',
      '1. summary 使用简洁中文，1 到 2 句话。',
      '2. todos 只保留明确可执行事项，没有就返回空数组。',
      '3. ideas 只保留值得后续展开的想法，没有就返回空数组。',
      '4. 每个数组最多 3 条。',
      '',
      'note 原文：',
      content,
    ].join('\n');

    const rawOutput = await runHermesPrompt(prompt);
    const parsed = parseHermesJsonObject(rawOutput);
    if (!parsed) {
      return null;
    }

    const summary = String(parsed.summary || '').trim();
    const todos = normalizeStringArray(parsed.todos);
    const ideas = normalizeStringArray(parsed.ideas);

    if (!summary && todos.length === 0 && ideas.length === 0) {
      return null;
    }

    return {
      summary,
      todos,
      ideas,
    };
  }

  function formatNoteSaveReply(item) {
    const lines = [`已保存到 notes。`, `ID: ${item.id}`, `标题: ${item.title}`];
    const summary = String(item.ai_summary || item.summary || '').trim();
    const todos = Array.isArray(item.extracted_todos) ? item.extracted_todos : [];
    const ideas = Array.isArray(item.extracted_ideas) ? item.extracted_ideas : [];

    if (summary) {
      lines.push('', `摘要：${summary}`);
    }

    if (todos.length > 0) {
      lines.push('', '提取的 TODO：');
      lines.push(...todos.map((todo) => `- ${todo}`));
    }

    if (ideas.length > 0) {
      lines.push('', '提取的想法：');
      lines.push(...ideas.map((idea) => `- ${idea}`));
    }

    return lines.join('\n');
  }

  return {
    saveStructuredItem,
    formatListReply,
    archiveItem,
    generateDailyReport,
    bindDailyReportChat,
    startDailyReportScheduler,
  };
}

module.exports = {
  createAssistantService,
};
