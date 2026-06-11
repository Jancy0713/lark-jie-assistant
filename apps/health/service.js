function createHealthService(deps) {
  const {
    config,
    buildTitleFromText,
    createRecordId,
    getCurrentTimeParts,
    appendHealthEvent,
    listHealthEvents,
    readHealthProfile,
    writeHealthTables,
  } = deps;

  function savePhRecord({ text, message }) {
    const content = String(text || '').trim();
    if (!content) {
      return 'pH 内容为空，未保存。';
    }

    const phValue = extractPhValue(content, { allowBareNumber: true });
    if (phValue === null) {
      return '没有识别到 pH 数值。例子：pH: 6.5 15:00 空腹，吃药前测。';
    }

    const event = createBaseEvent({
      type: 'ph',
      text: content,
      message,
      payload: {
        ph: phValue,
        time: extractTime(content),
        context: removeKnownPieces(content),
        status: classifyPh(phValue),
      },
    });

    appendHealthEvent(event);
    rebuildHealthTables();

    return [
      `已记录尿液 pH：${formatNumber(phValue)}`,
      `状态：${formatPhStatus(event.payload.status)}`,
      '目标区间：6.2 ~ 6.8；> 7.0 需要留意碱化过度风险。',
      '用药调整请以医生方案为准。',
    ].join('\n');
  }

  function saveMedicationRecord({ text, message }) {
    const content = String(text || '').trim();
    if (!content) {
      return '用药内容为空，未保存。';
    }

    const event = createBaseEvent({
      type: 'medication',
      text: content,
      message,
      payload: {
        medication: content.includes('友来特') ? '友来特' : '友来特（枸橼酸氢钾钠颗粒）',
        spoon_count: extractSpoonCount(content),
        time: extractTime(content),
        raw_dose: content,
      },
    });

    appendHealthEvent(event);
    rebuildHealthTables();

    const doseText =
      event.payload.spoon_count === null
        ? content
        : `${formatNumber(event.payload.spoon_count)} 平勺`;

    return [
      `已记录用药：${doseText}`,
      '标准参考：早 1 平勺、中 1 平勺、晚 2 平勺。',
      '若根据 pH 临时调整，建议同时记录“测量时间、pH、调整原因”。',
    ].join('\n');
  }

  function saveHealthNote({ text, message }) {
    const content = String(text || '').trim();
    if (!content) {
      return '健康记录内容为空，未保存。';
    }

    const event = createBaseEvent({
      type: 'note',
      text: content,
      message,
      payload: {
        title: buildTitleFromText(content),
        ph: extractPhValue(content, { allowBareNumber: false }),
        time: extractTime(content),
        water_ml: extractWaterMl(content),
        medication_dose: extractMedicationDoseText(content),
        symptoms: extractSymptomText(content),
      },
    });

    appendHealthEvent(event);
    rebuildHealthTables();
    return [`已保存健康记录。`, `摘要：${event.summary}`].join('\n');
  }

  function getTodayHealthLog({ chatId }) {
    const { dateKey } = getCurrentTimeParts(config.assistant.timezone);
    const events = listHealthEvents({ chatId, dateKey });
    return formatHealthLogReply({
      title: `健康今日日志 ${dateKey}`,
      events,
    });
  }

  function getRecentHealthLog({ chatId, days }) {
    const { dateKey } = getCurrentTimeParts(config.assistant.timezone);
    const dateFrom = shiftDate(dateKey, -(Number(days) || 7) + 1);
    const events = listHealthEvents({ chatId, dateFrom, dateTo: dateKey });
    return formatHealthLogReply({
      title: `健康近${Number(days) || 7}天记录`,
      events,
    });
  }

  function getHealthProfileReply() {
    const profile = readHealthProfile();
    if (!profile) {
      return '还没有健康档案。';
    }

    const patient = profile.patient || {};
    const condition = profile.condition || {};
    const stent = profile.stent || {};
    const medication = profile.medication || {};

    return [
      '友来特用药管理档案',
      `患者：${patient.sex || '未知'}，${patient.age || '未知'}岁`,
      `主要问题：${condition.cause || '未记录'}`,
      `手术：${condition.surgery_name || '未记录'}（${condition.surgery_date || '日期未记录'}）`,
      `支架：${stent.brand || ''} ${stent.ref || ''}，${stent.size || ''}，最长留置 ${stent.max_indwelling_months || '?'} 个月`,
      `用药：${medication.name || '未记录'}`,
      `pH 目标：${medication.target_ph_range || '未记录'}`,
      `饮水目标：${medication.water_goal_ml_per_day || '未记录'} ml/天`,
      '',
      '说明：此档案用于记录和复盘，不替代医生诊疗意见。',
    ].join('\n');
  }

  function createBaseEvent({ type, text, message, payload }) {
    const now = new Date().toISOString();
    const dateKey = extractDateKey(text) || getCurrentTimeParts(config.assistant.timezone).dateKey;

    return {
      id: createRecordId('health_evt'),
      schema_version: 'health_record.v1',
      created_at: now,
      updated_at: now,
      chat_id: message.chat_id || '',
      source: 'feishu',
      source_message_id: message.message_id || '',
      date_key: dateKey,
      type,
      raw_text: text,
      summary: buildHealthSummary(type, payload, text),
      payload,
    };
  }

  function rebuildHealthTables() {
    if (typeof writeHealthTables !== 'function') {
      return;
    }

    const events = listHealthEvents({});
    const rows = buildDailyTableRows(events);
    writeHealthTables({
      markdown: renderDailyMarkdownTable(rows),
    });
  }

  return {
    savePhRecord,
    saveMedicationRecord,
    saveHealthNote,
    getTodayHealthLog,
    getRecentHealthLog,
    getHealthProfileReply,
  };
}

function extractPhValue(text, options = {}) {
  const source = String(text || '');
  const explicitMatch = source.match(/(?:pH|ph)\s*(?:是|为|=|:|：)?\s*([0-9]+(?:\.[0-9]+)?)/i);
  const match = explicitMatch || (options.allowBareNumber ? source.match(/([0-9]+(?:\.[0-9]+)?)/) : null);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0 || value > 14) return null;
  return value;
}

function extractSpoonCount(text) {
  const source = String(text || '');
  const match = source.match(/([0-9]+(?:\.[0-9]+)?|半)\s*(?:平勺|勺)/);
  if (!match) return null;
  if (match[1] === '半') return 0.5;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function extractWaterMl(text) {
  const source = String(text || '');
  const mlMatch = source.match(/(?:喝水|饮水|水)\D{0,8}([0-9]{3,4})\s*(?:ml|毫升)?/i);
  if (mlMatch) {
    const value = Number(mlMatch[1]);
    return Number.isFinite(value) ? value : null;
  }

  const literMatch = source.match(/(?:喝水|饮水|水)\D{0,8}([0-9]+(?:\.[0-9]+)?)\s*(?:l|升)/i);
  if (!literMatch) return null;
  const value = Number(literMatch[1]) * 1000;
  return Number.isFinite(value) ? Math.round(value) : null;
}

function extractMedicationDoseText(text) {
  const source = String(text || '');
  if (!/友来特|用药|吃药|平勺|半勺/.test(source)) {
    return '';
  }

  const segments = source
    .split(/[。；;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => /友来特|用药|吃药|平勺|半勺/.test(item));

  return segments.join('；').slice(0, 120);
}

function extractSymptomText(text) {
  const source = String(text || '');
  const keywords = [
    '痛',
    '疼',
    '不适',
    '刺激',
    '尿色',
    '发热',
    '体温',
    '感染',
    '血尿',
    '尿频',
    '尿急',
    '腰',
    '腹',
    '膀胱',
  ];

  if (!keywords.some((keyword) => source.includes(keyword))) {
    return '';
  }

  const segments = source
    .split(/[。；;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => keywords.some((keyword) => item.includes(keyword)));

  return segments.join('；').slice(0, 160);
}

function extractTime(text) {
  const match = String(text || '').match(/(\d{1,2})[:：点](\d{2})?/);
  if (!match) return '';
  const hour = String(match[1]).padStart(2, '0');
  const minute = String(match[2] || '00').padStart(2, '0');
  return `${hour}:${minute}`;
}

function extractDateKey(text) {
  const match = String(text || '').match(/(20\d{2})[-年](\d{1,2})[-月](\d{1,2})/);
  if (!match) return '';
  return `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
}

function removeKnownPieces(text) {
  return String(text || '')
    .replace(/(?:pH|ph)?\s*[0-9]+(?:\.[0-9]+)?/i, '')
    .replace(/\d{1,2}[:：点]\d{0,2}/, '')
    .trim();
}

function classifyPh(value) {
  if (value < 6.2) return 'low';
  if (value <= 6.8) return 'target';
  if (value <= 7.0) return 'borderline_high';
  return 'high';
}

function formatPhStatus(status) {
  const labels = {
    low: '偏酸，低于目标区间',
    target: '在目标区间',
    borderline_high: '略高，接近 7.0',
    high: '偏碱，超过 7.0',
  };
  return labels[status] || status;
}

function buildHealthSummary(type, payload, text) {
  if (type === 'ph') {
    return `pH ${formatNumber(payload.ph)}，${formatPhStatus(payload.status)}`;
  }

  if (type === 'medication') {
    if (payload.spoon_count !== null) {
      return `友来特 ${formatNumber(payload.spoon_count)} 平勺`;
    }
    return `用药记录：${text}`;
  }

  return String(text || '').replace(/\s+/g, ' ').slice(0, 80);
}

function formatHealthLogReply({ title, events }) {
  if (!events || events.length === 0) {
    return `${title}\n暂无健康记录。`;
  }

  const lines = [title];
  const sorted = [...events].sort((a, b) => {
    const aTime = a.payload?.time || '';
    const bTime = b.payload?.time || '';
    return `${a.date_key} ${aTime}`.localeCompare(`${b.date_key} ${bTime}`);
  });

  for (const event of sorted.slice(-30)) {
    const time = event.payload?.time ? ` ${event.payload.time}` : '';
    lines.push(`- ${event.date_key}${time} ${event.summary}`);
  }

  const phValues = sorted
    .filter((event) => event.type === 'ph' && Number.isFinite(event.payload?.ph))
    .map((event) => event.payload.ph);

  if (phValues.length > 0) {
    const latest = phValues[phValues.length - 1];
    lines.push('');
    lines.push(`最近一次 pH：${formatNumber(latest)}（${formatPhStatus(classifyPh(latest))}）`);
  }

  return lines.join('\n');
}

function buildDailyTableRows(events) {
  const rowMap = new Map();

  for (const event of events || []) {
    if (event.payload?.superseded) {
      continue;
    }

    const dateKey = event.date_key || '';
    if (!dateKey) continue;
    const payload = event.payload || {};

    if (event.type === 'procedure') {
      continue;
    }

    const testTime = payload.test_time || payload.time || payload.planned_time || '';
    const rowKey = `${dateKey} ${normalizeSortTime(testTime)}`;
    const row = getOrCreateMedicationTableRow(rowMap, rowKey, {
      date: dateKey,
      test_time: testTime,
    });

    if (event.type === 'ph') {
      if (Number.isFinite(payload.ph)) {
        row.ph.push(formatNumber(payload.ph));
      } else if (Number.isFinite(payload.ph_min) && Number.isFinite(payload.ph_max)) {
        row.ph.push(`${formatNumber(payload.ph_min)}~${formatNumber(payload.ph_max)}`);
      }

      if (payload.context) row.notes.push(payload.context);
    }

    if (event.type === 'medication') {
      const value =
        payload.spoon_count === null || payload.spoon_count === undefined
          ? payload.raw_dose || event.raw_text
          : `${formatNumber(payload.spoon_count)} 平勺`;
      row.medication.push(value);
      if (payload.actual_time) {
        row.actual_medication_time.push(payload.actual_time);
      } else if (payload.spoon_count !== null && payload.spoon_count !== undefined && payload.time) {
        row.actual_medication_time.push(payload.time);
      }
      if (payload.notes) row.notes.push(payload.notes.join('；'));
    }

    if (event.type === 'note') {
      if (Number.isFinite(payload.ph)) {
        row.ph.push(formatNumber(payload.ph));
      } else if (payload.result && payload.time) {
        row.ph.push(payload.result);
      }

      if (payload.medication_dose) row.medication.push(payload.medication_dose);
      if (payload.water_ml) row.notes.push(`饮水 ${payload.water_ml}ml`);
      if (payload.symptoms) row.notes.push(payload.symptoms);
      if (!payload.ph && !payload.result && !payload.medication_dose && !payload.water_ml && !payload.symptoms) {
        row.notes.push(event.summary || event.raw_text || '');
      }
    }
  }

  return Array.from(rowMap.values())
    .map((row) => ({
      date: row.date,
      test_time: row.test_time,
      ph: uniqueJoined(row.ph),
      actual_medication_time: uniqueJoined(row.actual_medication_time),
      medication: uniqueJoined(row.medication),
      notes: uniqueJoined(row.notes),
    }))
    .sort((a, b) => `${a.date} ${normalizeSortTime(a.test_time)}`.localeCompare(`${b.date} ${normalizeSortTime(b.test_time)}`));
}

function renderDailyMarkdownTable(rows) {
  const lines = [
    '# 友来特用药管理记录表',
    '',
    '这张表用于按时间点管理友来特用药和尿液 pH，原始数据仍以 `events.jsonl` 为准。',
    '',
    '| 日期 | 测试时间 | pH | 实际吃药时间 | 友来特 | 场景/备注 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const row of rows) {
    lines.push(
      `| ${escapeMarkdownCell(row.date)} | ${escapeMarkdownCell(row.test_time)} | ${escapeMarkdownCell(row.ph)} | ${escapeMarkdownCell(row.actual_medication_time)} | ${escapeMarkdownCell(row.medication)} | ${escapeMarkdownCell(row.notes)} |`
    );
  }

  if (rows.length === 0) {
    lines.push('| 暂无 |  |  |  |  |  |');
  }

  return `${lines.join('\n')}\n`;
}

function escapeMarkdownCell(value) {
  return String(value || '').replace(/\|/g, '/').replace(/\n/g, ' ').trim();
}

function getOrCreateMedicationTableRow(rowMap, key, defaults) {
  if (!rowMap.has(key)) {
    rowMap.set(key, {
      date: defaults.date,
      test_time: defaults.test_time,
      ph: [],
      actual_medication_time: [],
      medication: [],
      notes: [],
    });
  }

  return rowMap.get(key);
}

function uniqueJoined(values) {
  const unique = [];
  for (const value of values || []) {
    const text = String(value || '').trim();
    if (text && !unique.includes(text)) {
      unique.push(text);
    }
  }
  return unique.join('；');
}

function normalizeSortTime(time) {
  const text = String(time || '').trim();
  if (text === '早上') return '08:00';
  if (text === '中午') return '12:00';
  if (text === '下午') return '15:00';
  if (text === '晚上') return '20:00';
  if (/^\d{2}:\d{2}$/.test(text)) return text;
  return text || '99:99';
}

function shiftDate(dateKey, offsetDays) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function formatNumber(value) {
  return Number(value).toFixed(2).replace(/\.?0+$/, '');
}

module.exports = {
  createHealthService,
  buildDailyTableRows,
  renderDailyMarkdownTable,
};
