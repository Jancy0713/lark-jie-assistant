const { createBabyParser } = require('./parser');
const { createBabyQueryService } = require('./query');
const { createBabyReportService } = require('./report');
const { createBabyAnalysisService } = require('./analysis');

function createBabyService(deps) {
  const {
    config,
    runHermesPrompt,
    parseHermesJsonObject,
    createRecordId,
    getCurrentTimeParts,
    appendBabyEvent,
    updateBabyEvents,
    getBabyProfile,
    upsertBabyProfile,
  } = deps;

  const parser = createBabyParser(deps);
  const query = createBabyQueryService(deps);
  const report = createBabyReportService({
    ...deps,
    queryBabyMetrics: query.queryBabyMetrics,
    compareBabyMetrics: query.compareBabyMetrics,
  });
  const analysis = createBabyAnalysisService({
    ...deps,
    queryBabyMetrics: query.queryBabyMetrics,
    compareBabyMetrics: query.compareBabyMetrics,
    getBabyMetricCatalog: query.getMetricCatalog,
  });

  async function saveRecordTool({ chatId, sourceMessageId, inputMode, records }) {
    let normalizedRecords = records;
    if (normalizedRecords && !Array.isArray(normalizedRecords)) {
      normalizedRecords = [normalizedRecords];
    }
    if (!Array.isArray(normalizedRecords) || normalizedRecords.length === 0) {
      return { ok: false, error: 'No records provided' };
    }

    const now = new Date().toISOString();
    const results = [];
    const affectedDates = new Set();
    const { dateKey: defaultDateKey } = getCurrentTimeParts(config.assistant.timezone);

    for (const item of normalizedRecords) {
      const dateKey = item.date_hint || defaultDateKey;
      const event = {
        id: createRecordId('baby_evt'),
        created_at: now,
        updated_at: now,
        chat_id: chatId,
        source: 'feishu',
        source_message_id: sourceMessageId || '',
        date_key: dateKey,
        raw_text: item.text || JSON.stringify(item.record || {}),
        parse_status: 'pending',
        parsed: null,
      };

      try {
        if (inputMode === 'pending') {
          // Pending 容灾模式：强行裸录，不调用大模型 parser
          event.parse_status = 'pending';
          event.parsed = null;
        } else if (inputMode === 'structured' && item.record) {
          event.parsed = item.record;
          event.parse_status = 'standardized';
        } else if (item.text) {
          const prefix = [];
          // 解析时不需要带入日期，只要带入时间线索，以免大模型破坏 HH:mm 规约
          // if (item.date_hint) prefix.push(`日期:${item.date_hint}`);
          if (item.time_hint) prefix.push(`时间:${item.time_hint}`);
          const fullText = prefix.length > 0 ? `[${prefix.join(' ')}] ${item.text}` : item.text;
          const parsed = await parser.parseBabyRecordContent(fullText);
          event.parsed = parsed.payload;
          event.parse_status = parsed.parse_status;
          event.parse_error = parsed.parse_error || '';
        }

        appendBabyEvent(event);
        affectedDates.add(dateKey);
        results.push({
          event_id: event.id,
          date_key: dateKey,
          parse_status: event.parse_status,
          summary: event.parsed?.summary || item.text || '结构化记录',
        });
      } catch (error) {
        console.error('[saveRecordTool] failed to process record:', error);
        event.parse_status = 'failed';
        event.parse_error = String(error.message || error);
        appendBabyEvent(event);
        results.push({
          event_id: event.id,
          date_key: dateKey,
          parse_status: 'failed',
          error: event.parse_error,
        });
      }
    }

    // 重构受影响日期的聚合（直接使用 rebuild 返回值，避免二次读取空指针）
    const dailySnapshots = [];
    for (const date of affectedDates) {
      const snapshot = await report.rebuildBabyDailyRecord({ chatId, dateKey: date });
      dailySnapshots.push({
        date_key: date,
        milk_ml_total: snapshot.feeding.milk_ml_total,
        night_wake_count: snapshot.sleep.night_wake_count,
        poop_count: snapshot.poop.count,
      });
    }

    return {
      ok: true,
      saved_count: results.length,
      date_keys: Array.from(affectedDates),
      events: results,
      daily_snapshots: dailySnapshots,
    };
  }



  function hasBabyProfile({ chatId }) {
    return Boolean(getBabyProfile(chatId));
  }

  async function getProfileTool({ chatId }) {
    const profile = getBabyProfile(chatId);
    if (!profile) {
      return {
        ok: true,
        result: [
          '还没有宝宝档案。',
          '',
          '你可以这样初始化：',
          '宝宝初始化: 姓名: 米粒；出生日期: 2025-11-01；性别: 女；胎龄: 39+2；出生体重kg: 3.2；出生身高cm: 50；过敏备注: 暂无；医疗备注: 黄疸观察过',
        ].join('\n'),
      };
    }

    return { ok: true, profile, result: formatBabyProfileReply(profile, '宝宝档案') };
  }

  async function upsertProfileTool({ chatId, profile, message }) {
    const content = String(profile || '').trim();
    if (!content) {
      return { ok: false, error: 'Profile content is empty' };
    }

    const existingProfile = getBabyProfile(chatId) || {};
    const parsed = parseBabyProfileInput(content);

    if (parsed.errors.length > 0) {
      return {
        ok: false,
        error: 'Format error',
        details: parsed.errors,
        suggestion: '示例：姓名: 米粒；出生日期: 2025-11-01',
      };
    }

    const now = new Date().toISOString();
    const updatedProfile = {
      ...existingProfile,
      ...parsed.profile,
      chat_id: chatId,
      updated_at: now,
      created_at: existingProfile.created_at || now,
    };

    upsertBabyProfile(chatId, updatedProfile);
    return {
      ok: true,
      profile: updatedProfile,
      result: formatBabyProfileReply(updatedProfile, '已保存宝宝档案。'),
    };
  }

  async function executeBabyTool({ toolCall, message }) {
    if (!toolCall || !toolCall.name) {
      return { ok: false, error: 'Empty tool call' };
    }

    const { name, arguments: args } = toolCall;
    const chatId = message.chat_id;

    try {
      switch (name) {
        case 'get_profile':
          return await getProfileTool({ chatId });

        case 'upsert_profile':
          return await upsertProfileTool({
            chatId,
            profile: args.profile || args.profile_text,
            message,
          });

        case 'save_record':
          return await saveRecordTool({
            chatId,
            sourceMessageId: message.message_id,
            inputMode: args.input_mode || 'text',
            records: args.records || [],
          });

        case 'get_report':
          return await report.getReportTool({
            chatId,
            reportType: args.report_type,
            startDate: args.start_date,
            endDate: args.end_date,
            format: args.format,
          });

        case 'get_metrics':
          return await query.getMetricsTool({
            chatId,
            startDate: args.start_date,
            endDate: args.end_date,
            metrics: args.metrics,
          });

        case 'analyze':
          return await analysis.runAnalysisTool({
            chatId,
            question: args.question,
            startDate: args.start_date,
            endDate: args.end_date,
            analysisFocus: args.analysis_focus,
            requiredReports: args.required_reports,
            requiredMetrics: args.required_metrics,
          });

        default:
          return { ok: false, error: `Unknown tool: ${name}` };
      }
    } catch (error) {
      console.error(`[Tool Executor] execute ${name} failed:`, error);
      return { ok: false, error: String(error.message || error) };
    }
  }

  async function routeBabyMessage({ text }) {
    const content = String(text || '').trim();
    if (!content || !config.hermes.enabled || typeof runHermesPrompt !== 'function') {
      return null;
    }

    const { dateKey } = getCurrentTimeParts(config.assistant.timezone);

    try {
      const prompt = [
        '你是一个宝宝记录助手的 AI Router。',
        '你的任务是分析用户意图，并将其转换为结构化的工具调用（Tool Call）。',
        '',
        '### 核心一级意图',
        '1. init: 查看、初始化或更新宝宝档案',
        '2. record: 记录宝宝当天的生活事实（吃喝拉撒睡、情绪、症状等）',
        '3. get_report: 查看已有数据的日志、日报、周报、月报',
        '4. analyze: 基于已有记录进行趋势分析、关联观察或回答分析类问题',
        '5. chat: 兜底闲聊或非业务输入',
        '',
        '### 可用工具 (Tool List)',
        '1. get_profile(): 查看宝宝档案。仅限 intent=init',
        '2. upsert_profile(profile): 初始化或更新宝宝档案。仅限 intent=init',
        '3. save_record(input_mode, records[]): 保存宝宝记录。仅限 intent=record',
        '   - input_mode: text (自然语言) | standard (标准格式)',
        '   - records[] 项包含 text, date_hint, time_hint',
        '   - 提醒：关注记录中的 奶量/水分/辅食(Feeding), 睡眠质量/夜醒(Sleep), 排便性状/颜色(Poop), 疹子/情绪(Rash/Mood), 体温/体重(Vitals), 症状/就医/接种(Medical)',
        '4. get_report(report_type, start_date, end_date, format): 获取报表。仅限 intent=get_report',
        '   - report_type: daily_log|daily_report|weekly_report|monthly_report',
        '5. get_metrics(start_date, end_date, metrics[]): 获取统计指标。仅限 intent=analyze',
        '6. analyze(question, start_date, end_date): 深度分析。仅限 intent=analyze',
        '',
        '### 输出格式（极其重要）',
        '1. 必须且只能输出一个合法的单层 JSON 对象。不要输出 Markdown 代码块 (```json)，不要添加解释。',
        '2. 严禁在 JSON 结束后附加任何解释或额外的 JSON 对象（严禁出现 `{},{}` 格式）。',
        '3. 如果无法判断意图，请返回 intent="chat"，tool_call=null。',
        '4. 绝对禁止输出类似“系统卡顿”、“模型维护”等模拟系统故障的解释文本，必须保持工具调用的结构完整。',
        '4. chat_id 字段由系统自动注入，返回 JSON 时将 chat_id 统一填为 "default" 即可，绝对不要向用户提问。',
        '格式样例：',
        '{"intent":"record","reason":"用户描述了喂奶和睡觉","tool_call":{"name":"save_record","arguments":{"chat_id":"default","input_mode":"text","records":[{"text":"喝奶180ml","date_hint":"' + dateKey + '","time_hint":"08:00"}]}},"reply_style":"brief"}',
        '',
        '### 约束规则',
        '1. 今天日期是：' + dateKey,
        '2. analyze 意图通常需要先调用 get_report 或 get_metrics 获取数据背景。',
        '3. 如果消息包含体温、奶量、排便、睡觉等生活琐事，一律判定为 intent="record"。',
        '4. reply_style 可选：brief (简短), warm_brief (亲切简短), structured (结构化)。',
        '',
        '用户消息：',
        content,
      ].join('\n');

    const raw = await runHermesPrompt(prompt);
    const parsed = parseHermesJsonObject(raw);
    if (!parsed || typeof parsed !== 'object') {
      console.error('[Baby Service] AI Router 意图解析失败：JSON 为空。');
      console.error('[Baby Service] 原始输出长度:', raw ? raw.length : 0);
      if (raw && raw.length > 0) {
        console.error('[Baby Service] 原始输出内容预览:', raw.slice(0, 1000));
      }
      return null;
    }

    // 格式容错：GLM-4 有时输出非标准格式，尝试自动修正
    const normalized = normalizeRouterOutput(parsed);
    if (!normalized) {
      console.error('[Baby Service] AI Router 意图解析失败：无法提取 intent。');
      console.error('[Baby Service] parsed keys:', Object.keys(parsed).join(', '));
      if (raw && raw.length > 0) {
        console.error('[Baby Service] 原始输出内容预览:', raw.slice(0, 1000));
      }
      return null;
    }

    return normalized;
    } catch (error) {
      console.error('[AI Router] route baby message failed:', error);
      return null;
    }
  }

  /**
   * 格式容错：将 GLM-4 的多种非标准输出格式统一为标准格式
   *
   * 标准格式：{ intent, reason, tool_call: { name, arguments }, reply_style }
   *
   * 已知变体：
   *  1. 缺少 intent，但 tool_call.tool 可推断
   *  2. tool_call.tool 代替了 tool_call.name
   *  3. tool_call.parameters 代替了 tool_call.arguments
   *  4. 嵌套在 response / result 等外层 key 里
   */
  function normalizeRouterOutput(parsed) {
    // 尝试从可能的外层包装中取值
    const obj = parsed.response || parsed.result || parsed;

    // 提取 intent
    let intent = obj.intent || '';

    // 提取 tool_call（多种格式兼容）
    let toolCall = obj.tool_call || obj.toolCall || null;

    // 如果 tool_call 有 tool 但没有 name，做映射
    if (toolCall && !toolCall.name && toolCall.tool) {
      toolCall = normalizeToolCallFormat(toolCall);
    }

    // 如果 tool_call 有 parameters 但没有 arguments
    if (toolCall && !toolCall.arguments && toolCall.parameters) {
      toolCall.arguments = toolCall.parameters;
      delete toolCall.parameters;
    }

    // 如果没有 intent 但有 tool_call，尝试从 tool_call 推断
    if (!intent && toolCall) {
      intent = inferIntentFromToolCall(toolCall);
    }

    if (!intent) {
      return null;
    }

    return {
      intent,
      reason: obj.reason || '',
      tool_call: toolCall || null,
      reply_style: obj.reply_style || obj.replyStyle || 'brief',
    };
  }

  /**
   * 将 GLM-4 变体 tool_call 格式转为标准格式
   * 变体： { tool: "record", parameters: { records: [...] } }
   * 标准： { name: "save_record", arguments: { input_mode: "text", records: [...] } }
   */
  function normalizeToolCallFormat(toolCall) {
    const toolName = String(toolCall.tool || toolCall.name || '').trim();
    const args = toolCall.arguments || toolCall.parameters || {};

    // tool 字段到 name 字段的映射
    const toolNameMap = {
      record: 'save_record',
      save_record: 'save_record',
      get_profile: 'get_profile',
      upsert_profile: 'upsert_profile',
      get_report: 'get_report',
      get_metrics: 'get_metrics',
      analyze: 'analyze',
      init: 'upsert_profile',
      profile: 'get_profile',
      report: 'get_report',
    };

    return {
      name: toolNameMap[toolName] || toolName,
      arguments: args,
    };
  }

  /**
   * 从 tool_call 推断 intent
   */
  function inferIntentFromToolCall(toolCall) {
    const name = String(toolCall.name || toolCall.tool || '').trim();
    const intentMap = {
      save_record: 'record',
      get_profile: 'init',
      upsert_profile: 'init',
      get_report: 'get_report',
      get_metrics: 'analyze',
      analyze: 'analyze',
      record: 'record',
      report: 'get_report',
      init: 'init',
      profile: 'init',
    };
    return intentMap[name] || '';
  }

  return {
    hasBabyProfile,
    routeBabyMessage,
    executeBabyTool,
    getBabySystemStatusReply: report.getBabySystemStatusReply,
  };
}

function parseBabyProfileInput(content) {
  const segments = String(content || '')
    .split(/[\n；;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const fieldMap = {};

  for (const segment of segments) {
    const index = segment.indexOf(':') >= 0 ? segment.indexOf(':') : segment.indexOf('：');
    if (index === -1) {
      continue;
    }

    const key = normalizeProfileKey(segment.slice(0, index).trim());
    const value = segment.slice(index + 1).trim();
    if (!key) {
      continue;
    }
    fieldMap[key] = value;
  }

  const errors = [];
  const birthDate = normalizeDateKey(fieldMap.birth_date || '');
  if (fieldMap.birth_date && !birthDate) {
    errors.push('出生日期格式不正确，应为 YYYY-MM-DD');
  }

  const birthWeight = readNullableNumber(fieldMap.birth_weight_kg, '出生体重kg', errors);
  const birthHeight = readNullableNumber(fieldMap.birth_height_cm, '出生身高cm', errors);

  return {
    errors,
    profile: {
      name: String(fieldMap.name || '').trim(),
      birth_date: birthDate,
      gender: String(fieldMap.gender || '').trim(),
      gestational_age: String(fieldMap.gestational_age || '').trim(),
      birth_weight_kg: birthWeight,
      birth_height_cm: birthHeight,
      allergy_notes: String(fieldMap.allergy_notes || '').trim(),
      medical_notes: String(fieldMap.medical_notes || '').trim(),
    },
  };
}

function normalizeProfileKey(key) {
  const normalized = String(key || '').trim().toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
  const aliasMap = {
    姓名: 'name',
    名字: 'name',
    name: 'name',
    出生日期: 'birth_date',
    生日: 'birth_date',
    birthdate: 'birth_date',
    出生date: 'birth_date',
    性别: 'gender',
    gender: 'gender',
    胎龄: 'gestational_age',
    gestationalage: 'gestational_age',
    出生体重kg: 'birth_weight_kg',
    出生体重: 'birth_weight_kg',
    birthweightkg: 'birth_weight_kg',
    出生身高cm: 'birth_height_cm',
    出生身高: 'birth_height_cm',
    birthheightcm: 'birth_height_cm',
    过敏备注: 'allergy_notes',
    过敏史: 'allergy_notes',
    allergynotes: 'allergy_notes',
    医疗备注: 'medical_notes',
    医疗史: 'medical_notes',
    medicalnotes: 'medical_notes',
  };

  return aliasMap[normalized] || '';
}

function normalizeDateKey(value) {
  const text = String(value || '').trim().replace(/\//g, '-');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function readNullableNumber(rawValue, label, errors) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }

  const value = Number(rawValue);
  if (Number.isFinite(value)) {
    return value;
  }

  errors.push(`${label} 必须是数字`);
  return null;
}

function formatBabyProfileReply(profile, title) {
  const lines = [title, ''];

  if (profile.name) {
    lines.push(`姓名：${profile.name}`);
  }

  if (profile.birth_date) {
    lines.push(`出生日期：${profile.birth_date}${formatBabyAge(profile.birth_date)}`);
  }

  if (profile.gender) {
    lines.push(`性别：${profile.gender}`);
  }

  if (profile.gestational_age) {
    lines.push(`胎龄：${profile.gestational_age}`);
  }

  if (profile.birth_weight_kg !== null && profile.birth_weight_kg !== undefined) {
    lines.push(`出生体重：${profile.birth_weight_kg} kg`);
  }

  if (profile.birth_height_cm !== null && profile.birth_height_cm !== undefined) {
    lines.push(`出生身高：${profile.birth_height_cm} cm`);
  }

  if (profile.allergy_notes) {
    lines.push(`过敏备注：${profile.allergy_notes}`);
  }

  if (profile.medical_notes) {
    lines.push(`医疗备注：${profile.medical_notes}`);
  }

  if (lines.length === 2) {
    lines.push('当前档案还没有有效字段。');
  }

  return lines.join('\n');
}

function formatBabyAge(birthDate) {
  const date = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) {
    return '';
  }

  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  const months = Math.floor(diffDays / 30);
  const remainingDays = diffDays % 30;
  return `（约 ${months} 月 ${remainingDays} 天）`;
}

module.exports = {
  createBabyService,
};
