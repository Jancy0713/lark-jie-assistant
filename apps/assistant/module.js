function createAssistantModule(deps) {
  const {
    listItems,
    saveStructuredItem,
    formatListReply,
    generateDailyReport,
    archiveItem,
    bindDailyReportChat,
    startDailyReportScheduler,
  } = deps;

  return {
    mode: 'assistant',

    async tryHandleCommand({ text, message }) {
      const normalized = text.trim();

      if (/^使用说明$/i.test(normalized)) {
        return getUsageGuideText();
      }

      if (/^(idea[:：]\s*)/i.test(normalized)) {
        return saveStructuredItem({
          category: 'idea',
          text: normalized.replace(/^(idea[:：]\s*)/i, ''),
          message,
        });
      }

      if (/^(todo[:：]\s*)/i.test(normalized)) {
        return saveStructuredItem({
          category: 'todo',
          text: normalized.replace(/^(todo[:：]\s*)/i, ''),
          message,
        });
      }

      if (/^(note|notes)[:：]\s*/i.test(normalized)) {
        return saveStructuredItem({
          category: 'notes',
          text: normalized.replace(/^(note|notes)[:：]\s*/i, ''),
          message,
        });
      }

      if (/^(reference|ref)[:：]\s*/i.test(normalized)) {
        return saveStructuredItem({
          category: 'reference',
          text: normalized.replace(/^(reference|ref)[:：]\s*/i, ''),
          message,
        });
      }

      if (/^灵感列表$/i.test(normalized)) {
        return formatListReply(
          listItems({ category: 'idea', status: 'active', chatId: message.chat_id }),
          'ideas'
        );
      }

      if (/^待办记录$/i.test(normalized)) {
        return formatListReply(
          listItems({ category: 'todo', status: 'active', chatId: message.chat_id }),
          'todos'
        );
      }

      if (/^(今日日报|今日汇报|日报|daily report)$/i.test(normalized)) {
        return generateDailyReport();
      }

      if (/^(archive)\s+(.+)$/i.test(normalized)) {
        const match = normalized.match(/^(archive)\s+(.+)$/i);
        return archiveItem(message.chat_id, match[2]);
      }

      return null;
    },

    onIncomingMessage({ message }) {
      if (message.chat_type === 'p2p') {
        bindDailyReportChat(message.chat_id);
      }
    },

    startModeServices() {
      startDailyReportScheduler();
    },

    getDisabledHermesReply() {
      return [
        '当前 AI 对话未开启。',
        '现在可以先使用确定性命令，例如：',
        '- 使用说明',
        '- idea: ...',
        '- todo: ...',
        '- note: ...',
        '- 今日日报',
      ].join('\n');
    },

    getHermesRoleIntro() {
      return '你是一个接入飞书机器人的本地 Hermes 助手。';
    },
  };
}

function getUsageGuideText() {
  return [
    '我是你的个人助理，建议这样使用我：',
    '',
    '记录灵感',
    '格式：idea: 内容',
    '例子：idea: 做一个自动整理灵感的机器人',
    '',
    '记录任务',
    '格式：todo: 内容',
    '例子：todo: 周五前整理机器人需求',
    '',
    '记录长段原文/背景',
    '格式：note: 内容',
    '例子：note: 我今天想到一个方向，想做一个帮我沉淀灵感的系统……',
    '',
    '记录资料结论',
    '格式：reference: 内容',
    '例子：reference: 查到这个方案成本更低，可优先考虑',
    '',
    '归档内容',
    '格式：archive 关键词',
    '例子：archive 自动整理灵感',
  ].join('\n');
}

module.exports = {
  createAssistantModule,
};
