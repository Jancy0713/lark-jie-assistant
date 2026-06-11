const { createHealthModule } = require('../apps/health/module');
const { createHealthService } = require('../apps/health/service');
const { buildTitleFromText, createRecordId, getCurrentTimeParts } = require('../lib/shared');

async function main() {
  const state = {
    events: [],
    profile: {
      patient: { sex: '女', age: 31 },
      condition: {
        cause: '先天性左侧输尿管狭窄导致远端梗阻',
        surgery_name: '左侧输尿管双J管置入术',
        surgery_date: '2026-06-04',
      },
      stent: {
        brand: 'Cook Medical Universa Firm',
        ref: 'UFH-626-R',
        size: '6.0 Fr / 26 cm',
        max_indwelling_months: 12,
      },
      medication: {
        name: '友来特（枸橼酸氢钾钠颗粒）',
        target_ph_range: '6.2 ~ 6.8',
        water_goal_ml_per_day: '2000 ~ 3000',
      },
    },
    tables: {
      markdown: '',
    },
  };

  const service = createHealthService({
    config: {
      assistant: {
        timezone: 'Asia/Shanghai',
      },
    },
    buildTitleFromText,
    createRecordId,
    getCurrentTimeParts,
    appendHealthEvent(record) {
      state.events.push(JSON.parse(JSON.stringify(record)));
    },
    listHealthEvents(filter = {}) {
      return state.events.filter((event) => {
        if (filter.chatId && event.chat_id && event.chat_id !== filter.chatId) {
          return false;
        }

        if (filter.dateKey && event.date_key !== filter.dateKey) {
          return false;
        }

        if (filter.dateFrom && String(event.date_key || '') < String(filter.dateFrom)) {
          return false;
        }

        if (filter.dateTo && String(event.date_key || '') > String(filter.dateTo)) {
          return false;
        }

        return true;
      });
    },
    readHealthProfile() {
      return state.profile;
    },
    writeHealthTables(tables) {
      state.tables = tables;
    },
  });

  const module = createHealthModule({
    savePhRecord: service.savePhRecord,
    saveMedicationRecord: service.saveMedicationRecord,
    saveHealthNote: service.saveHealthNote,
    getTodayHealthLog: service.getTodayHealthLog,
    getRecentHealthLog: service.getRecentHealthLog,
    getHealthProfileReply: service.getHealthProfileReply,
  });

  const message = { chat_id: 'health-chat', message_id: 'h1' };

  const phReply = await module.tryHandleCommand({
    text: 'pH: 6.5 15:00 空腹，吃药前测',
    message,
  });
  assertIncludes(phReply, '已记录尿液 pH：6.5', 'pH 保存回复不正确');

  const medicationReply = await module.tryHandleCommand({
    text: '用药: 晚 2 平勺',
    message: { ...message, message_id: 'h2' },
  });
  assertIncludes(medicationReply, '已记录用药：2 平勺', '用药保存回复不正确');

  const noteReply = await module.tryHandleCommand({
    text:
      '健康记录: 今天 pH 是 6.6，下午 3 点空腹测的。今天饮水 2300ml，膀胱有一点刺激感。',
    message: { ...message, message_id: 'h-note' },
  });
  assertIncludes(noteReply, '已保存健康记录。', '话疗式健康记录未保存');

  const todayReply = await module.tryHandleCommand({
    text: '健康今日日志',
    message: { ...message, message_id: 'h3' },
  });
  assertIncludes(todayReply, '健康今日日志', '今日日志标题不正确');
  assertIncludes(todayReply, 'pH 6.5', '今日日志缺少 pH 记录');

  const profileReply = await module.tryHandleCommand({
    text: '健康档案',
    message: { ...message, message_id: 'h4' },
  });
  assertIncludes(profileReply, '友来特用药管理档案', '健康档案标题不正确');
  assertIncludes(profileReply, '友来特', '健康档案缺少用药信息');

  assertIncludes(state.tables.markdown, '| 日期 | 测试时间 | pH | 实际吃药时间 | 友来特 |', '固定 Markdown 表未生成');
  assertIncludes(state.tables.markdown, '6.6', '固定 Markdown 表缺少话疗记录 pH');

  if (state.events.length !== 3) {
    throw new Error(`健康事件数量不正确：${state.events.length}`);
  }

  console.log('HEALTH_SMOKE_TEST_OK');
}

function assertIncludes(source, expected, message) {
  if (!String(source || '').includes(expected)) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
