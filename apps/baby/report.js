function createBabyReportService(deps) {
  const {
    config,
    runHermesPrompt,
    getBabyProfile,
    queryBabyMetrics,
    compareBabyMetrics,
    getCurrentTimeParts,
    shiftDateKey,
    mergeUniqueStrings,
    mergeObjectEntries,
    listBabyEvents,
    listBabyDailyRecords,
    upsertBabyDailyRecord,
  } = deps;

  const RANGE_SUMMARY_METRICS = [
    'recorded_days',
    'milk_total',
    'water_total',
    'poop_total',
    'night_wake_total',
    'night_feed_total',
    'nap_total',
    'rash_days',
    'abnormal_days',
    'urine_event_count',
    'crying_event_count',
    'care_event_count',
    'medical_visit_event_count',
    'milestone_event_count',
    'food_list',
  ];

  async function rebuildBabyDailyRecord({ chatId, dateKey }) {
    const events = listBabyEvents({ chatId, dateKey });
    const now = new Date().toISOString();
    const record = {
      chat_id: chatId,
      date_key: dateKey,
      created_at: now,
      updated_at: now,
      event_count: events.length,
      source_event_ids: events.map((event) => event.id),
      summaries: [],
      parse_statuses: [],
      feeding: {
        milk_ml_total: 0,
        water_ml_total: 0,
        night_feeding_count: 0,
        foods: [],
        notes: [],
        sessions: [],
      },
      sleep: {
        nap_count: 0,
        night_wake_count: 0,
        sleep_quality: '',
        notes: [],
        sessions: [],
        wake_actions: [],
      },
      poop: {
        count: 0,
        descriptions: [],
        abnormal: false,
        events: [],
      },
      rash: {
        present: false,
        locations: [],
        descriptions: [],
        events: [],
      },
      mood: {
        tags: [],
        notes: [],
      },
      activity: [],
      medication: [],
      medication_events: [],
      abnormal_signs: [],
      questions: [],
      vitals: {
        temperature_c: null,
        weight_kg: null,
        events: [],
      },
      symptoms: [],
      symptom_events: [],
      spit_up_events: [],
      vaccinations: [],
      urine_events: [],
      measurement_events: [],
      medical_visit_events: [],
      allergy_food_observation_events: [],
      care_events: [],
      crying_events: [],
      bedtime_routine_events: [],
      behavior_events: [],
      milestone_events: [],
      tags: [],
      raw_texts: events.map((event) => event.raw_text),
    };

    for (const event of events) {
      record.parse_statuses.push(event.parse_status || 'unknown');

      if (event.parsed && event.parsed.summary) {
        mergeUniqueStrings(record.summaries, [event.parsed.summary]);
      }

      const parsed = event.parsed || {};
      const feeding = parsed.feeding || {};
      const sleep = parsed.sleep || {};
      const poop = parsed.poop || {};
      const rash = parsed.rash || {};
      const mood = parsed.mood || {};

      record.feeding.milk_ml_total += Number(feeding.milk_ml_total || 0);
      record.feeding.water_ml_total += Number(feeding.water_ml_total || 0);
      record.feeding.night_feeding_count += Number(feeding.night_feeding_count || 0);
      mergeUniqueStrings(record.feeding.foods, feeding.foods);
      mergeUniqueStrings(record.feeding.notes, feeding.notes);
      mergeObjectEntries(record.feeding.sessions, feeding.sessions);

      record.sleep.nap_count += Number(sleep.nap_count || 0);
      record.sleep.night_wake_count += Number(sleep.night_wake_count || 0);
      if (sleep.sleep_quality) {
        record.sleep.sleep_quality = String(sleep.sleep_quality).trim();
      }
      mergeUniqueStrings(record.sleep.notes, sleep.notes);
      mergeObjectEntries(record.sleep.sessions, sleep.sessions);
      mergeObjectEntries(record.sleep.wake_actions, sleep.wake_actions);

      record.poop.count += Number(poop.count || 0);
      mergeUniqueStrings(record.poop.descriptions, poop.descriptions);
      if (poop.abnormal === true) {
        record.poop.abnormal = true;
      }
      mergeObjectEntries(record.poop.events, poop.events);

      if (rash.present === true) {
        record.rash.present = true;
      }
      mergeUniqueStrings(record.rash.locations, rash.locations);
      mergeUniqueStrings(record.rash.descriptions, rash.descriptions);
      mergeObjectEntries(record.rash.events, rash.events);

      mergeUniqueStrings(record.mood.tags, mood.tags);
      mergeUniqueStrings(record.mood.notes, mood.notes);
      mergeUniqueStrings(record.activity, parsed.activity);
      mergeUniqueStrings(record.medication, parsed.medication);
      mergeObjectEntries(record.medication_events, parsed.medication_events);
      mergeUniqueStrings(record.abnormal_signs, parsed.abnormal_signs);
      mergeUniqueStrings(record.questions, parsed.questions);
      mergeUniqueStrings(record.symptoms, parsed.symptoms);
      mergeObjectEntries(record.symptom_events, parsed.symptom_events);
      mergeObjectEntries(record.spit_up_events, parsed.spit_up_events);
      mergeObjectEntries(record.vaccinations, parsed.vaccinations);
      mergeObjectEntries(record.urine_events, parsed.urine_events);
      mergeObjectEntries(record.measurement_events, parsed.measurement_events);
      mergeObjectEntries(record.medical_visit_events, parsed.medical_visit_events);
      mergeObjectEntries(
        record.allergy_food_observation_events,
        parsed.allergy_food_observation_events
      );
      mergeObjectEntries(record.care_events, parsed.care_events);
      mergeObjectEntries(record.crying_events, parsed.crying_events);
      mergeObjectEntries(record.bedtime_routine_events, parsed.bedtime_routine_events);
      mergeObjectEntries(record.behavior_events, parsed.behavior_events);
      mergeObjectEntries(record.milestone_events, parsed.milestone_events);
      mergeUniqueStrings(record.tags, parsed.tags);

      if (parsed.vitals && parsed.vitals.temperature_c !== null) {
        record.vitals.temperature_c = parsed.vitals.temperature_c;
      }

      if (parsed.vitals && parsed.vitals.weight_kg !== null) {
        record.vitals.weight_kg = parsed.vitals.weight_kg;
      }
      mergeObjectEntries(record.vitals.events, parsed.vitals?.events);
    }

    record.summary =
      record.summaries.length > 0
        ? record.summaries.join('；')
        : '今天已记录宝宝状态原文，待后续补充结构化整理。';

    const existing = getBabyDailyRecord({ chatId, dateKey });
    if (existing && existing.created_at) {
      record.created_at = existing.created_at;
    }

    await upsertBabyDailyRecord(record);
    return record;
  }

  function getBabyDailyRecord({ chatId, dateKey }) {
    return (
      listBabyDailyRecords({ chatId, dateKey })
        .sort((a, b) => String(a.updated_at || '').localeCompare(String(b.updated_at || '')))
        .pop() || null
    );
  }

  function getBabyDailyLogReply({ chatId, dateKey }) {
    const record = getBabyDailyRecord({ chatId, dateKey });
    if (!record) {
      return `还没有 ${dateKey} 的宝宝记录。`;
    }

    return formatBabyDailyRecord(record);
  }

  async function getBabyDailyReportReply({ chatId, dateKey }) {
    return getBabyRangeReportReply({
      chatId,
      startDate: dateKey,
      endDate: dateKey,
      label: '宝宝今日日报',
      emptyText: `还没有 ${dateKey} 的宝宝记录。`,
    });
  }

  async function getBabyWeeklyReportReply({ chatId }) {
    const { dateKey: endDate } = getCurrentTimeParts(config.assistant.timezone);
    const startDate = shiftDateKey(endDate, -6);
    const compareEndDate = shiftDateKey(startDate, -1);
    const compareStartDate = shiftDateKey(compareEndDate, -6);

    return getBabyRangeReportReply({
      chatId,
      startDate,
      endDate,
      label: '宝宝本周报告',
      emptyText: '最近一周还没有宝宝记录。',
      compareStartDate,
      compareEndDate,
      includeAiAnalysis: true,
    });
  }

  async function getBabyMonthlyReportReply({ chatId }) {
    const { dateKey: endDate } = getCurrentTimeParts(config.assistant.timezone);
    const startDate = shiftDateKey(endDate, -29);
    return getBabyRangeReportReply({
      chatId,
      startDate,
      endDate,
      label: '宝宝本月报告',
      emptyText: '最近一月还没有宝宝记录。',
    });
  }

  async function getBabyRangeReportReply({
    chatId,
    startDate,
    endDate,
    label,
    emptyText,
    compareStartDate = '',
    compareEndDate = '',
    includeAiAnalysis = false,
  }) {
    const records = getBabyRangeRecords({ chatId, startDate, endDate });
    if (records.length === 0) {
      return emptyText;
    }

    const metricResult = getRangeMetricResult({ chatId, startDate, endDate });
    const stats = buildBabyRangeStats(metricResult);
    const lines = [`${label}（${startDate} ~ ${endDate}）`, ''];
    pushRangeSummaryLines(lines, stats);

    if (compareStartDate && compareEndDate) {
      const previousRecords = getBabyRangeRecords({
        chatId,
        startDate: compareStartDate,
        endDate: compareEndDate,
      });
      const comparisonResult =
        typeof compareBabyMetrics === 'function'
          ? compareBabyMetrics({
              chatId,
              currentStartDate: startDate,
              currentEndDate: endDate,
              previousStartDate: compareStartDate,
              previousEndDate: compareEndDate,
              metrics: RANGE_SUMMARY_METRICS,
            })
          : null;
      const previousStats = comparisonResult
        ? buildBabyRangeStats(comparisonResult.previous)
        : previousRecords.length > 0
          ? buildBabyRangeStats(
              getRangeMetricResult({
                chatId,
                startDate: compareStartDate,
                endDate: compareEndDate,
              })
            )
          : null;
      const comparisonReply = await buildWeeklyComparisonReply({
        chatId,
        startDate,
        endDate,
        stats,
        metricResult,
        records,
        compareStartDate,
        compareEndDate,
        previousStats,
        comparisonResult,
        previousRecords,
        includeAiAnalysis,
      });

      if (comparisonReply) {
        lines.push('', comparisonReply);
      }
    } else {
      lines.push('', `趋势观察：${buildBabyTrendLine(records)}`);
    }

    return lines.join('\n');
  }

  function formatBabyRecordSavedReply(event, dailyRecord) {
    const parsed = event.parsed || {};
    const lines = ['已保存宝宝记录。', `日期：${event.date_key}`, `事件 ID: ${event.id}`];

    if (parsed.summary) {
      lines.push('', `整理摘要：${parsed.summary}`);
    }

    if (event.parse_status === 'fallback') {
      lines.push('', '本次使用了本地兜底整理，后续可在模型可用时补充更细结构。');
    }

    if (dailyRecord) {
      lines.push(
        '',
        `当日累计：奶量 ${dailyRecord.feeding.milk_ml_total} ml，夜醒 ${dailyRecord.sleep.night_wake_count} 次，排便 ${dailyRecord.poop.count} 次。`
      );
    }

    return lines.join('\n');
  }

  function formatBabyDailyRecord(record) {
    const lines = [
      `宝宝今日日志（${record.date_key}）`,
      '',
      `记录条数：${record.event_count}`,
      `摘要：${record.summary}`,
      '',
      `喂养：奶量 ${record.feeding.milk_ml_total} ml，饮水 ${record.feeding.water_ml_total} ml，夜奶 ${record.feeding.night_feeding_count} 次`,
      `睡眠：白天小睡 ${record.sleep.nap_count} 次，夜醒 ${record.sleep.night_wake_count} 次${record.sleep.sleep_quality ? `，睡眠评价 ${record.sleep.sleep_quality}` : ''}`,
      `排便：${record.poop.count} 次${record.poop.descriptions.length > 0 ? `，${record.poop.descriptions.join('、')}` : ''}`,
    ];

    if (record.rash.present || record.rash.locations.length > 0 || record.rash.descriptions.length > 0) {
      lines.push(
        `皮肤：${record.rash.present ? '有疹子记录' : '有皮肤观察'}${record.rash.locations.length > 0 ? `，位置 ${record.rash.locations.join('、')}` : ''}`
      );
    }

    if (record.mood.tags.length > 0) {
      lines.push(`情绪：${record.mood.tags.join('、')}`);
    }

    if (record.activity.length > 0) {
      lines.push(`活动：${record.activity.join('、')}`);
    }

    if ((record.feeding.sessions || []).length > 0) {
      lines.push(`喂养记录数：${record.feeding.sessions.length}`);
    }

    if ((record.sleep.sessions || []).length > 0) {
      lines.push(`睡眠片段数：${record.sleep.sessions.length}`);
    }

    if ((record.sleep.wake_actions || []).length > 0) {
      lines.push(`夜醒处理记录数：${record.sleep.wake_actions.length}`);
    }

    if ((record.poop.events || []).length > 0) {
      lines.push(`排便事件数：${record.poop.events.length}`);
    }

    if ((record.rash.events || []).length > 0) {
      lines.push(`红疹事件数：${record.rash.events.length}`);
    }

    if ((record.medication_events || []).length > 0) {
      lines.push(`用药事件数：${record.medication_events.length}`);
    }

    if (record.abnormal_signs.length > 0) {
      lines.push(`异常关注：${record.abnormal_signs.join('、')}`);
    }

    if (record.symptoms.length > 0) {
      lines.push(`症状：${record.symptoms.join('、')}`);
    }

    if ((record.symptom_events || []).length > 0) {
      lines.push(`症状事件数：${record.symptom_events.length}`);
    }

    if ((record.spit_up_events || []).length > 0) {
      lines.push(`吐奶事件数：${record.spit_up_events.length}`);
    }

    if (record.vitals.temperature_c !== null || record.vitals.weight_kg !== null) {
      lines.push(
        `体征：${record.vitals.temperature_c !== null ? `体温 ${record.vitals.temperature_c}℃` : ''}${record.vitals.temperature_c !== null && record.vitals.weight_kg !== null ? '，' : ''}${record.vitals.weight_kg !== null ? `体重 ${record.vitals.weight_kg}kg` : ''}`
      );
    }

    if ((record.vaccinations || []).length > 0) {
      lines.push(`疫苗记录数：${record.vaccinations.length}`);
    }

    if ((record.urine_events || []).length > 0) {
      lines.push(`排尿/尿布事件数：${record.urine_events.length}`);
    }

    if ((record.measurement_events || []).length > 0) {
      lines.push(`身体测量记录数：${record.measurement_events.length}`);
    }

    if ((record.medical_visit_events || []).length > 0) {
      lines.push(`就医记录数：${record.medical_visit_events.length}`);
    }

    if ((record.allergy_food_observation_events || []).length > 0) {
      lines.push(`新食物/过敏观察数：${record.allergy_food_observation_events.length}`);
    }

    if ((record.care_events || []).length > 0) {
      lines.push(`护理事件数：${record.care_events.length}`);
    }

    if ((record.crying_events || []).length > 0) {
      lines.push(`哭闹事件数：${record.crying_events.length}`);
    }

    if ((record.bedtime_routine_events || []).length > 0) {
      lines.push(`睡前流程记录数：${record.bedtime_routine_events.length}`);
    }

    if ((record.behavior_events || []).length > 0) {
      lines.push(`特殊行为记录数：${record.behavior_events.length}`);
    }

    if ((record.milestone_events || []).length > 0) {
      lines.push(`里程碑记录数：${record.milestone_events.length}`);
    }

    if ((record.vitals.events || []).length > 0) {
      lines.push(`体温事件数：${record.vitals.events.length}`);
    }

    if (record.questions.length > 0) {
      lines.push(`待观察问题：${record.questions.join('、')}`);
    }

    return lines.join('\n');
  }

  function getBabySystemStatusReply({ chatId }) {
    const today = getCurrentTimeParts(config.assistant.timezone).dateKey;
    const todayEvents = listBabyEvents({ chatId, dateKey: today });
    const todayDailyRecord = getBabyDailyRecord({ chatId, dateKey: today });

    return [
      '宝宝系统状态',
      '',
      `时区：${config.assistant.timezone}`,
      `Hermes 总开关：${config.hermes.enabled ? '开启' : '关闭'}`,
      `宝宝记录 AI 解析：${config.hermes.babyRecordAiEnabled ? '开启' : '关闭'}`,
      `今日事件数：${todayEvents.length}`,
      `今日日聚合：${todayDailyRecord ? '已生成' : '未生成'}`,
      '',
      '如果你现在只是测试基础链路，保持 AI 关闭即可。',
    ].join('\n');
  }

  function getBabyRangeRecords({ chatId, startDate, endDate }) {
    return listBabyDailyRecords({
      chatId,
      dateFrom: startDate,
      dateTo: endDate,
    }).sort((a, b) => String(a.date_key).localeCompare(String(b.date_key)));
  }

  function getRangeMetricResult({ chatId, startDate, endDate }) {
    if (typeof queryBabyMetrics === 'function') {
      return queryBabyMetrics({
        chatId,
        startDate,
        endDate,
        metrics: RANGE_SUMMARY_METRICS,
      });
    }

    const records = getBabyRangeRecords({ chatId, startDate, endDate });
    return {
      start_date: startDate,
      end_date: endDate,
      days: records.length,
      metrics: {
        recorded_days: records.length,
        milk_total: sumRecordField(records, (record) => record.feeding?.milk_ml_total),
        water_total: sumRecordField(records, (record) => record.feeding?.water_ml_total),
        poop_total: sumRecordField(records, (record) => record.poop?.count),
        night_wake_total: sumRecordField(records, (record) => record.sleep?.night_wake_count),
        night_feed_total: sumRecordField(records, (record) => record.feeding?.night_feeding_count),
        nap_total: sumRecordField(records, (record) => record.sleep?.nap_count),
        rash_days: records.filter((record) => record.rash?.present).length,
        abnormal_days: records.filter(
          (record) => record.poop?.abnormal || (record.abnormal_signs || []).length > 0
        ).length,
        urine_event_count: sumRecordField(records, (record) => (record.urine_events || []).length),
        crying_event_count: sumRecordField(records, (record) => (record.crying_events || []).length),
        care_event_count: sumRecordField(records, (record) => (record.care_events || []).length),
        medical_visit_event_count: sumRecordField(
          records,
          (record) => (record.medical_visit_events || []).length
        ),
        milestone_event_count: sumRecordField(
          records,
          (record) => (record.milestone_events || []).length
        ),
        food_list: collectFoods(records),
      },
    };
  }

  function buildBabyRangeStats(metricResult) {
    const metrics = metricResult?.metrics || {};

    return {
      days: Number(metricResult?.days || metrics.recorded_days || 0),
      milkTotal: Number(metrics.milk_total || 0),
      waterTotal: Number(metrics.water_total || 0),
      nightWakeTotal: Number(metrics.night_wake_total || 0),
      nightFeedTotal: Number(metrics.night_feed_total || 0),
      napTotal: Number(metrics.nap_total || 0),
      poopTotal: Number(metrics.poop_total || 0),
      rashDays: Number(metrics.rash_days || 0),
      abnormalDays: Number(metrics.abnormal_days || 0),
      urineEvents: Number(metrics.urine_event_count || 0),
      careEvents: Number(metrics.care_event_count || 0),
      cryingEvents: Number(metrics.crying_event_count || 0),
      medicalVisitEvents: Number(metrics.medical_visit_event_count || 0),
      milestoneEvents: Number(metrics.milestone_event_count || 0),
      foods: Array.isArray(metrics.food_list) ? metrics.food_list : [],
    };
  }

  function buildBabyTrendLine(records) {
    if (records.length < 2) {
      return '样本还少，先继续记录几天。';
    }

    const midpoint = Math.floor(records.length / 2);
    const firstHalf = records.slice(0, midpoint);
    const secondHalf = records.slice(midpoint);
    const firstNightWake = safeAverageNumber(
      sumRecordField(firstHalf, (record) => record.sleep?.night_wake_count),
      firstHalf.length
    );
    const secondNightWake = safeAverageNumber(
      sumRecordField(secondHalf, (record) => record.sleep?.night_wake_count),
      secondHalf.length
    );
    const firstMilk = safeAverageNumber(
      sumRecordField(firstHalf, (record) => record.feeding?.milk_ml_total),
      firstHalf.length
    );
    const secondMilk = safeAverageNumber(
      sumRecordField(secondHalf, (record) => record.feeding?.milk_ml_total),
      secondHalf.length
    );

    const nightWakeTrend =
      secondNightWake > firstNightWake
        ? '夜醒较前半段偏多'
        : secondNightWake < firstNightWake
          ? '夜醒较前半段偏少'
          : '夜醒整体变化不明显';

    const milkTrend =
      secondMilk > firstMilk
        ? '奶量较前半段偏高'
        : secondMilk < firstMilk
          ? '奶量较前半段偏低'
          : '奶量整体变化不明显';

    return `${nightWakeTrend}，${milkTrend}。`;
  }

  async function buildWeeklyComparisonReply({
    chatId,
    startDate,
    endDate,
    stats,
    metricResult,
    records,
    compareStartDate,
    compareEndDate,
    previousStats,
    comparisonResult,
    previousRecords,
    includeAiAnalysis,
  }) {
    if (!previousStats) {
      return '较上周：上周样本不足，先继续累计记录。';
    }

    if (includeAiAnalysis && config.hermes.enabled && typeof runHermesPrompt === 'function') {
      try {
        const aiReply = await generateWeeklyComparisonReply({
          chatId,
          startDate,
          endDate,
          stats,
          metricResult,
          records,
          compareStartDate,
          compareEndDate,
          previousStats,
          comparisonResult,
          previousRecords,
        });

        if (String(aiReply || '').trim()) {
          return ['较上周分析：', String(aiReply).trim()].join('\n');
        }
      } catch (error) {
        console.error(
          '[Hermes] weekly baby report analysis failed, fallback to local summary:',
          error
        );
      }
    }

    return buildWeeklyComparisonFallbackReply({
      stats,
      previousStats,
      compareStartDate,
      compareEndDate,
      comparisonResult,
    });
  }

  async function generateWeeklyComparisonReply({
    chatId,
    startDate,
    endDate,
    stats,
    metricResult,
    records,
    compareStartDate,
    compareEndDate,
    previousStats,
    comparisonResult,
    previousRecords,
  }) {
    const babyProfile = typeof getBabyProfile === 'function' ? getBabyProfile(chatId) : null;

    const prompt = [
      '你是一个宝宝周报分析助手。',
      '请根据本周和上周的结构化统计，做简短中文分析。',
      '要求：',
      '1. 必须明确写出较上周的变化。',
      '2. 只说有意义的变化，不要把所有字段逐条念一遍。',
      '3. 不做医疗诊断，不编造原因。',
      '4. 输出 3 到 6 行纯文本。',
      '',
      '宝宝档案：',
      JSON.stringify(babyProfile || {}, null, 2),
      '',
      `本周：${startDate} ~ ${endDate}`,
      JSON.stringify(buildWeeklyAiPayload(stats, metricResult, records), null, 2),
      '',
      `上周：${compareStartDate} ~ ${compareEndDate}`,
      JSON.stringify(
        buildWeeklyAiPayload(previousStats, comparisonResult?.previous, previousRecords),
        null,
        2
      ),
      '',
      '对比结果：',
      JSON.stringify(comparisonResult?.delta || {}, null, 2),
    ].join('\n');

    return runHermesPrompt(prompt);
  }

  function buildWeeklyAiPayload(stats, metricResult, records) {
    return {
      stats,
      metric_result: metricResult,
      records: records.map((record) => ({
        date_key: record.date_key,
        summary: record.summary,
        feeding: record.feeding,
        sleep: record.sleep,
        poop: record.poop,
        rash: record.rash,
        crying_events: record.crying_events,
        care_events: record.care_events,
        medical_visit_events: record.medical_visit_events,
      })),
    };
  }

  function buildWeeklyComparisonFallbackReply({
    stats,
    previousStats,
    compareStartDate,
    compareEndDate,
    comparisonResult,
  }) {
    const lines = [`较上周（${compareStartDate} ~ ${compareEndDate}）：`];
    const comparisons = [];
    const delta = comparisonResult?.delta || {};

    pushComparisonIfMeaningful(
      comparisons,
      '平均夜醒',
      safeAverageNumber(stats.nightWakeTotal, stats.days),
      safeAverageNumber(previousStats.nightWakeTotal, previousStats.days),
      '次/天'
    );
    pushComparisonIfMeaningful(
      comparisons,
      '平均夜奶',
      safeAverageNumber(stats.nightFeedTotal, stats.days),
      safeAverageNumber(previousStats.nightFeedTotal, previousStats.days),
      '次/天'
    );
    pushComparisonIfMeaningful(
      comparisons,
      '平均白天小睡',
      safeAverageNumber(stats.napTotal, stats.days),
      safeAverageNumber(previousStats.napTotal, previousStats.days),
      '次/天'
    );
    pushComparisonIfMeaningful(comparisons, '总奶量', stats.milkTotal, previousStats.milkTotal, 'ml');
    pushComparisonIfMeaningful(comparisons, '总饮水量', stats.waterTotal, previousStats.waterTotal, 'ml');
    pushComparisonIfMeaningful(comparisons, '总排便次数', stats.poopTotal, previousStats.poopTotal, '次');

    if (stats.rashDays !== previousStats.rashDays) {
      comparisons.push(`红疹记录天数${formatDeltaText(stats.rashDays - previousStats.rashDays, '天')}`);
    }

    if (stats.abnormalDays !== previousStats.abnormalDays) {
      comparisons.push(`异常天数${formatDeltaText(stats.abnormalDays - previousStats.abnormalDays, '天')}`);
    }

    if (typeof delta.crying_event_count === 'number' && delta.crying_event_count !== 0) {
      comparisons.push(`哭闹事件数${formatDeltaText(delta.crying_event_count, '次')}`);
    }

    if (typeof delta.care_event_count === 'number' && delta.care_event_count !== 0) {
      comparisons.push(`护理事件数${formatDeltaText(delta.care_event_count, '次')}`);
    }

    if (comparisons.length === 0) {
      lines.push('整体变化不明显。');
    } else {
      lines.push(...comparisons.slice(0, 5));
    }

    return lines.join('\n');
  }

  function pushRangeSummaryLines(lines, stats) {
    lines.push(`记录天数：${stats.days} 天`);
    lines.push(`总奶量：${stats.milkTotal} ml`);

    if (stats.waterTotal > 0) {
      lines.push(`总饮水量：${stats.waterTotal} ml`);
    }

    lines.push(`总排便次数：${stats.poopTotal} 次`);
    const avgPrefix = stats.days > 1 ? '平均' : '';
    const daySuffix = stats.days > 1 ? ' 次/天' : ' 次';

    lines.push(`${avgPrefix}夜醒：${safeAverage(stats.nightWakeTotal, stats.days)}${daySuffix}`);

    if (stats.nightFeedTotal > 0) {
      lines.push(`${avgPrefix}夜奶：${safeAverage(stats.nightFeedTotal, stats.days)}${daySuffix}`);
    }

    if (stats.napTotal > 0) {
      lines.push(`${avgPrefix}白天小睡：${safeAverage(stats.napTotal, stats.days)}${daySuffix}`);
    }

    if (stats.rashDays > 0) {
      lines.push(`出现红疹的天数：${stats.rashDays} 天`);
    }

    if (stats.abnormalDays > 0) {
      lines.push(`出现排便异常或其他异常的天数：${stats.abnormalDays} 天`);
    }

    if (stats.urineEvents > 0) {
      lines.push(`排尿事件：${stats.urineEvents} 条`);
    }

    if (stats.cryingEvents > 0) {
      lines.push(`哭闹事件：${stats.cryingEvents} 条`);
    }

    if (stats.careEvents > 0) {
      lines.push(`护理事件：${stats.careEvents} 条`);
    }

    if (stats.medicalVisitEvents > 0) {
      lines.push(`就医事件：${stats.medicalVisitEvents} 条`);
    }

    if (stats.milestoneEvents > 0) {
      lines.push(`发育里程碑：${stats.milestoneEvents} 条`);
    }

    if (stats.foods.length > 0) {
      lines.push(`常见食物：${stats.foods.join('、')}`);
    }
  }

  function pushComparisonIfMeaningful(lines, label, currentValue, previousValue, unit) {
    const delta = Number(currentValue || 0) - Number(previousValue || 0);
    const threshold = unit === 'ml' ? 30 : unit === '次' || unit === '天' ? 1 : 0.2;

    if (Math.abs(delta) < threshold) {
      return;
    }

    lines.push(`${label}${formatDeltaText(delta, unit)}`);
  }

  function formatDeltaText(delta, unit) {
    const absValue =
      unit === '次/天' ? Math.abs(delta).toFixed(1) : String(Math.round(Math.abs(delta)));

    if (delta > 0) {
      return `较上周增加 ${absValue} ${unit}`;
    }

    return `较上周减少 ${absValue} ${unit}`;
  }

  function safeAverage(total, count) {
    if (!count) {
      return '0.0';
    }

    return (total / count).toFixed(1);
  }

  function safeAverageNumber(total, count) {
    if (!count) {
      return 0;
    }

    return total / count;
  }

  function collectFoods(records) {
    const foods = [];

    for (const record of records) {
      mergeUniqueStrings(foods, record.feeding?.foods || []);
    }

    return foods;
  }

  function sumRecordField(records, selector) {
    let total = 0;

    for (const record of records) {
      total += Number(selector(record) || 0);
    }

    return total;
  }

  async function getReportTool({ chatId, reportType, startDate, endDate, format }) {
    const { dateKey: today } = getCurrentTimeParts(config.assistant.timezone);
    let finalStartDate = startDate;
    let finalEndDate = endDate;
    let label = '宝宝报告';

    switch (reportType) {
      case 'daily_log':
      case 'daily_report':
        finalStartDate = startDate || today;
        finalEndDate = startDate || today;
        label = reportType === 'daily_log' ? '宝宝今日日志' : '宝宝今日日报';
        break;
      case 'weekly_report':
        finalEndDate = today;
        finalStartDate = shiftDateKey(today, -6);
        label = '宝宝本周报告';
        break;
      case 'monthly_report':
        finalEndDate = today;
        finalStartDate = shiftDateKey(today, -29);
        label = '宝宝本月报告';
        break;
      case 'range_report':
        finalStartDate = startDate;
        finalEndDate = endDate;
        label = '宝宝区间汇总';
        break;
      default:
        return { ok: false, error: `Invalid report type: ${reportType}` };
    }

    if (reportType === 'daily_log') {
      const record = getBabyDailyRecord({ chatId, dateKey: finalStartDate });
      if (!record) {
        return {
          ok: true,
          report_type: reportType,
          range: { start_date: finalStartDate, end_date: finalEndDate },
          rendered_text: `还没有 ${finalStartDate} 的宝宝记录。`,
        };
      }
      return {
        ok: true,
        report_type: reportType,
        range: { start_date: finalStartDate, end_date: finalEndDate },
        summary: record.summary,
        stats: {
          milk_total: record.feeding.milk_ml_total,
          water_total: record.feeding.water_ml_total,
          poop_total: record.poop.count,
          night_wake_total: record.sleep.night_wake_count,
        },
        rendered_text: formatBabyDailyRecord(record),
      };
    }

    const records = getBabyRangeRecords({ chatId, startDate: finalStartDate, endDate: finalEndDate });
    const metricResult = getRangeMetricResult({ chatId, startDate: finalStartDate, endDate: finalEndDate });
    const stats = buildBabyRangeStats(metricResult);

    // 复用已有的回复拼装逻辑获取 rendered_text
    let compareStartDate = '';
    let compareEndDate = '';
    if (reportType === 'weekly_report') {
      compareEndDate = shiftDateKey(finalStartDate, -1);
      compareStartDate = shiftDateKey(compareEndDate, -6);
    }

    const renderedText = await getBabyRangeReportReply({
      chatId,
      startDate: finalStartDate,
      endDate: finalEndDate,
      label,
      emptyText: `该时段（${finalStartDate} ~ ${finalEndDate}）还没有宝宝记录。`,
      compareStartDate,
      compareEndDate,
      includeAiAnalysis: reportType === 'weekly_report',
    });

    return {
      ok: true,
      report_type: reportType,
      range: { start_date: finalStartDate, end_date: finalEndDate },
      summary: `${label}已生成`,
      stats: metricResult.metrics,
      records: records.map((r) => ({
        date_key: r.date_key,
        summary: r.summary,
      })),
      rendered_text: renderedText,
    };
  }

  return {
    rebuildBabyDailyRecord,
    getBabyDailyRecord,
    getReportTool,
    getBabySystemStatusReply,
  };
}

module.exports = {
  createBabyReportService,
};
