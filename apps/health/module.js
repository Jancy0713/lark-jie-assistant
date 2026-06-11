function createHealthModule(deps) {
  const {
    savePhRecord,
    saveMedicationRecord,
    saveHealthNote,
    getTodayHealthLog,
    getRecentHealthLog,
    getHealthProfileReply,
  } = deps;

  return {
    mode: 'health',

    async tryHandleCommand({ text, message }) {
      const normalized = text.trim();

      if (/^(健康使用说明|健康说明|使用说明)$/i.test(normalized)) {
        return getHealthUsageGuideText();
      }

      if (/^(健康档案|个人健康档案)$/i.test(normalized)) {
        return getHealthProfileReply();
      }

      if (/^(健康今日日志|今日日志|今日健康)$/i.test(normalized)) {
        return getTodayHealthLog({ chatId: message.chat_id });
      }

      if (/^(健康近7天|健康近期记录|近期健康)$/i.test(normalized)) {
        return getRecentHealthLog({ chatId: message.chat_id, days: 7 });
      }

      const phMatch = normalized.match(/^(?:ph|pH|尿液pH|尿液ph|健康pH|健康ph)[:：\s]+(.+)$/);
      if (phMatch) {
        return savePhRecord({
          text: phMatch[1],
          message,
        });
      }

      const medicationMatch = normalized.match(/^(?:用药|吃药|友来特|健康用药)[:：\s]+(.+)$/);
      if (medicationMatch) {
        return saveMedicationRecord({
          text: medicationMatch[1],
          message,
        });
      }

      const noteMatch = normalized.match(/^(?:健康记录|健康note|health note)[:：\s]+(.+)$/i);
      if (noteMatch) {
        return saveHealthNote({
          text: noteMatch[1],
          message,
        });
      }

      return null;
    },

    getDisabledHermesReply() {
      return [
        '当前 AI 对话未开启。',
        '健康项目可以先使用确定性命令：',
        '- 健康使用说明',
        '- pH: 6.5 15:00 空腹',
        '- 用药: 早 1 平勺',
        '- 健康今日日志',
        '- 健康档案',
      ].join('\n');
    },

    getHermesRoleIntro() {
      return [
        '你是一个接入飞书机器人的个人健康记录助手。',
        '你的职责是记录、整理、提醒和帮助用户复盘健康数据。',
        '不要替代医生诊断，不要自行给出明确医疗处方。',
        '涉及剂量调整时，提醒用户以医生方案为准。',
        '默认使用清楚、简洁的中文回复。',
      ].join('');
    },
  };
}

function getHealthUsageGuideText() {
  return [
    '我是个人健康管理记录助手，建议这样使用：',
    '',
    '记录尿液 pH',
    '格式：pH: 6.5 15:00 空腹，吃药前测',
    '',
    '记录友来特用药',
    '格式：用药: 早 1 平勺；中午跳过；晚 2 平勺',
    '',
    '记录其他健康事项',
    '格式：健康记录: 今天左肾术后恢复情况、饮水量、症状或医生交代',
    '',
    '查看记录',
    '格式：健康今日日志 / 健康近7天 / 健康档案',
    '',
    '说明：我只负责记录、整理和提醒，不替代医生判断；剂量调整请以医生方案为准。',
  ].join('\n');
}

module.exports = {
  createHealthModule,
};
