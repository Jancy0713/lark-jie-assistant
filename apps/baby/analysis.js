function createBabyAnalysisService(deps) {
  const {
    config,
    runHermesPrompt,
    getCurrentTimeParts,
    shiftDateKey,
    mergeUniqueStrings,
    listBabyDailyRecords,
    getBabyProfile,
    queryBabyMetrics,
    getBabyMetricCatalog,
  } = deps;

  const ANALYSIS_BASE_METRICS = [
    'recorded_days',
    'milk_total',
    'water_total',
    'night_wake_total',
    'night_feed_total',
    'nap_total',
    'poop_total',
    'rash_days',
    'abnormal_days',
    'food_list',
  ];

  async function getBabyAnalysisReply({ chatId, question }) {
    const normalizedQuestion = String(question || '').trim();
    if (!normalizedQuestion) {
      return '问题为空，请使用“宝宝分析: 你的问题”。';
    }

    const { dateKey: endDate } = getCurrentTimeParts(config.assistant.timezone);
    const startDate = shiftDateKey(endDate, -29);
    const records = getBabyRangeRecords({ chatId, startDate, endDate });
    if (records.length === 0) {
      return '最近还没有可分析的宝宝记录。';
    }

    const relevantRecords = selectRelevantRecordsForQuestion(records, normalizedQuestion);
    const babyProfile = getBabyProfile ? getBabyProfile(chatId) : null;
    const metricCatalog =
      typeof getBabyMetricCatalog === 'function' ? getBabyMetricCatalog() : null;
    const metricRequest = inferMetricRequestFromQuestion(normalizedQuestion);
    const summaryMetricResult =
      typeof queryBabyMetrics === 'function'
        ? queryBabyMetrics({
            chatId,
            startDate,
            endDate,
            metrics: ANALYSIS_BASE_METRICS,
          })
        : null;
    const stats = buildBabyRangeStats(summaryMetricResult, records);
    const metricResult =
      typeof queryBabyMetrics === 'function'
        ? queryBabyMetrics({
            chatId,
            startDate,
            endDate,
            metrics: metricRequest,
          })
        : null;

    if (config.hermes.enabled) {
      try {
        const aiReply = await generateBabyAnalysisReply({
          question: normalizedQuestion,
          startDate,
          endDate,
          stats,
          records,
          relevantRecords,
          babyProfile,
          metricCatalog,
          metricRequest,
          summaryMetricResult,
          metricResult,
        });
        if (aiReply) {
          return aiReply;
        }
      } catch (error) {
        console.error('[Hermes] baby analysis failed, fallback to local template:', error);
      }
    }

    return getBabyAnalysisFallbackReply({
      question: normalizedQuestion,
      records,
      startDate,
      endDate,
      babyProfile,
      metricResult,
    });
  }

  async function generateBabyAnalysisReply({
    question,
    startDate,
    endDate,
    stats,
    records,
    relevantRecords,
    babyProfile,
    metricCatalog,
    metricRequest,
    summaryMetricResult,
    metricResult,
  }) {
    const prompt = [
      '你是一个宝宝记录分析助手。',
      '你会收到用户问题、可用指标目录、基础汇总查询结果、按问题提取的专项指标查询结果、以及最近命中的宝宝记录。',
      '请只基于这些数据回答，不要编造数据。',
      '不能把相关性直接说成因果关系。',
      '不能做医疗诊断。',
      '如果证据不足，要明确说样本不足或记录不足。',
      '如果基础汇总查询和专项查询已经足够回答，就优先基于查询结果作答，不要忽略这些结果重新自由发挥。',
      '输出纯文本，不要输出代码块。',
      '建议回答结构：',
      '1. 先直接回答用户问题',
      '2. 再引用关键事实',
      '3. 最后说明目前还不能确定的地方',
      '',
      '时间范围：',
      `${startDate} ~ ${endDate}`,
      '',
      '用户问题：',
      question,
      '',
      '宝宝档案：',
      JSON.stringify(babyProfile || {}, null, 2),
      '',
      '可用指标目录：',
      JSON.stringify(metricCatalog || {}, null, 2),
      '',
      '指标使用说明：',
      buildMetricUsageGuide(),
      '',
      '基础汇总查询结果：',
      JSON.stringify(summaryMetricResult || {}, null, 2),
      '',
      '本题专项查询指标：',
      JSON.stringify(metricRequest || [], null, 2),
      '',
      '本题专项查询结果：',
      JSON.stringify(metricResult || {}, null, 2),
      '',
      '基础口径摘要：',
      JSON.stringify(stats, null, 2),
      '',
      '最近记录概览：',
      JSON.stringify(
        records.map((record) => ({
          date_key: record.date_key,
          summary: record.summary,
          feeding: record.feeding,
          sleep: record.sleep,
          poop: record.poop,
          rash: record.rash,
          mood: record.mood,
          symptoms: record.symptoms,
          abnormal_signs: record.abnormal_signs,
          urine_events: record.urine_events,
          measurement_events: record.measurement_events,
          medical_visit_events: record.medical_visit_events,
          allergy_food_observation_events: record.allergy_food_observation_events,
          care_events: record.care_events,
          crying_events: record.crying_events,
          bedtime_routine_events: record.bedtime_routine_events,
          behavior_events: record.behavior_events,
          milestone_events: record.milestone_events,
        })),
        null,
        2
      ),
      '',
      '与问题最相关的记录：',
      JSON.stringify(
        relevantRecords.map((record) => ({
          date_key: record.date_key,
          summary: record.summary,
          feeding: record.feeding,
          sleep: record.sleep,
          poop: record.poop,
          rash: record.rash,
          symptoms: record.symptoms,
          abnormal_signs: record.abnormal_signs,
          urine_events: record.urine_events,
          measurement_events: record.measurement_events,
          medical_visit_events: record.medical_visit_events,
          allergy_food_observation_events: record.allergy_food_observation_events,
          care_events: record.care_events,
          crying_events: record.crying_events,
          bedtime_routine_events: record.bedtime_routine_events,
          behavior_events: record.behavior_events,
          milestone_events: record.milestone_events,
        })),
        null,
        2
      ),
    ].join('\n');

    return runHermesPrompt(prompt);
  }

  function buildMetricUsageGuide() {
    return [
      '1. 问夜醒趋势时，优先看 `night_wake_total`、`night_wake_avg`、`high_night_wake_days`、`daily_breakdown`。',
      '2. 问吃奶是否变少，优先看 `milk_total`、`milk_avg`、`milk_recorded_days`、`low_milk_days`。',
      '3. 问吃奶和夜醒是否有关，优先结合 `low_milk_days`、`night_wake_avg`、`daily_breakdown`。',
      '4. 问排便异常或拉稀，优先看 `poop_total`、`poop_abnormal_days`、`poop_description_list`、`food_list`。',
      '5. 问红疹或皮肤，优先看 `rash_days`、`rash_location_list`、`rash_days_detail`、`food_list`。',
      '6. 问哭闹、护理、行为、睡前流程，优先看 `crying_event_count`、`crying_duration_total`、`care_event_count`、`care_type_list`、`behavior_list`、`bedtime_step_list`。',
      '7. 问就医、测量、过敏观察，优先看 `medical_visit_event_count`、`medical_visit_reason_list`、`latest_measurement`、`allergy_food_list`、`allergy_reaction_list`。',
      '8. `food_list`、`poop_abnormal_days`、`rash_days_detail` 只能帮助回看“同时记录了什么”，不能直接证明因果。',
      '9. 如果记录天数太少、相关事件天数很少，或没有命中专项指标，要明确说样本不足。',
      '10. 如果查询结果和个别原始记录表述不完全一致，以查询结果为主，再用相关记录做补充解释。',
    ].join('\n');
  }

  function getBabyAnalysisFallbackReply({
    question,
    records,
    startDate,
    endDate,
    babyProfile,
    metricResult,
  }) {
    const profileLine = formatBabyProfileContextLine(babyProfile);

    if (isFeedingWakeQuestion(question)) {
      return analyzeFeedingWakeRelation(
        records,
        question,
        startDate,
        endDate,
        profileLine,
        metricResult
      );
    }

    if (/夜醒|晚上醒|醒几次/.test(question)) {
      return analyzeNightWake(records, question, startDate, endDate, profileLine, metricResult);
    }

    if (/吃奶|奶量|夜奶/.test(question)) {
      return analyzeFeeding(records, question, startDate, endDate, profileLine, metricResult);
    }

    if (/拉|便便|大便|排便|拉稀/.test(question)) {
      return analyzePoop(records, question, startDate, endDate, profileLine, metricResult);
    }

    if (/红疹|疹子|皮肤/.test(question)) {
      return analyzeRash(records, question, startDate, endDate, profileLine, metricResult);
    }

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      '当前已支持夜醒、吃奶、排便、红疹这几类基础分析。',
      '新增记录字段也会进入 AI 分析上下文，例如哭闹、就医、护理、行为、里程碑等。',
      '如果你要问得更具体，可以直接说：',
      '- 最近夜醒是不是变多了',
      '- 拉稀那几天吃了什么',
      '- 最近吃奶少是不是和夜醒有关',
      '- 红疹出现前吃了什么',
    ].join('\n');
  }

  function getBabyRangeRecords({ chatId, startDate, endDate }) {
    return listBabyDailyRecords({
      chatId,
      dateFrom: startDate,
      dateTo: endDate,
    }).sort((a, b) => String(a.date_key).localeCompare(String(b.date_key)));
  }

  function buildBabyRangeStats(metricResult, records) {
    const metrics = metricResult?.metrics || {};
    return {
      days: Number(metricResult?.days || records.length || 0),
      milkTotal: Number(metrics.milk_total || 0),
      waterTotal: Number(metrics.water_total || 0),
      nightWakeTotal: Number(metrics.night_wake_total || 0),
      nightFeedTotal: Number(metrics.night_feed_total || 0),
      napTotal: Number(metrics.nap_total || 0),
      poopTotal: Number(metrics.poop_total || 0),
      rashDays: Number(metrics.rash_days || 0),
      abnormalDays: Number(metrics.abnormal_days || 0),
      foods: Array.isArray(metrics.food_list) ? metrics.food_list : collectFoodsForRecords(records),
    };
  }

  function analyzeNightWake(records, question, startDate, endDate, profileLine, metricResult) {
    const totalNightWake =
      metricResult?.metrics?.night_wake_total ??
      sumRecordField(records, (record) => record.sleep?.night_wake_count);
    const avgNightWake =
      metricResult?.metrics?.night_wake_avg ?? Number(safeAverage(totalNightWake, records.length));
    const dailyBreakdown = metricResult?.metrics?.daily_breakdown || [];
    const highWakeDays = dailyBreakdown.length
      ? dailyBreakdown.filter((record) => Number(record.night_wake_count || 0) >= 2)
      : records.filter((record) => Number(record.sleep?.night_wake_count || 0) >= 2);
    const matchingFoods = collectFoodsForRecords(
      highWakeDays.map((record) =>
        record.feeding ? record : records.find((item) => item.date_key === record.date_key) || {}
      )
    );

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      `最近记录 ${records.length} 天，平均夜醒 ${avgNightWake} 次/天。`,
      `夜醒 >= 2 次的天数：${highWakeDays.length} 天。`,
      `这些天记录到的食物：${matchingFoods.length > 0 ? matchingFoods.join('、') : '暂无明显食物记录'}。`,
      '结论：当前只能看出时间上的同时出现，不能直接判断因果。',
    ].join('\n');
  }

  function analyzeFeeding(records, question, startDate, endDate, profileLine, metricResult) {
    const milkDays = records.filter((record) => Number(record.feeding?.milk_ml_total || 0) > 0);
    const lowMilkDays =
      metricResult?.metrics?.low_milk_days ||
      records.filter(
        (record) =>
          Number(record.feeding?.milk_ml_total || 0) > 0 &&
          Number(record.feeding?.milk_ml_total || 0) < 180
      );
    const avgMilk = safeAverage(
      metricResult?.metrics?.milk_total ??
        sumRecordField(records, (record) => record.feeding?.milk_ml_total),
      milkDays.length || records.length
    );
    const avgNightWakeLowMilk = safeAverage(
      sumRecordField(
        lowMilkDays,
        (record) => record.sleep?.night_wake_count ?? record.night_wake_count
      ),
      lowMilkDays.length
    );

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      `有奶量记录的天数：${milkDays.length} 天，平均奶量 ${avgMilk} ml/天。`,
      `低奶量日（<180ml）：${lowMilkDays.length} 天。`,
      `低奶量日的平均夜醒：${avgNightWakeLowMilk} 次/天。`,
      '结论：可以先用这个结果做观察，但是否“因为吃少了所以夜醒更多”还不能直接下判断。',
    ].join('\n');
  }

  function analyzePoop(records, question, startDate, endDate, profileLine, metricResult) {
    const poopAbnormalDays =
      metricResult?.metrics?.poop_abnormal_days ||
      records.filter((record) => record.poop?.abnormal);
    const descriptions = [];
    for (const record of poopAbnormalDays) {
      mergeUniqueStrings(descriptions, record.poop?.descriptions || record.descriptions || []);
    }

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      `有排便记录的总次数：${metricResult?.metrics?.poop_total ?? sumRecordField(records, (record) => record.poop?.count)} 次。`,
      `排便异常天数：${poopAbnormalDays.length} 天。`,
      `异常描述：${descriptions.length > 0 ? descriptions.join('、') : '暂无明显异常描述'}。`,
      `这些天记录到的食物：${collectFoodsForPoopEntries(poopAbnormalDays).join('、') || '暂无明显食物记录'}。`,
      '结论：当前更适合做“哪些天同时出现了异常便便和某些食物”的回看。',
    ].join('\n');
  }

  function analyzeRash(records, question, startDate, endDate, profileLine, metricResult) {
    const rashDays = records.filter((record) => record.rash?.present);
    const locations = [];
    for (const record of rashDays) {
      mergeUniqueStrings(locations, record.rash?.locations || []);
    }

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      `有红疹记录的天数：${rashDays.length} 天。`,
      `红疹位置：${locations.length > 0 ? locations.join('、') : '暂无位置记录'}。`,
      `这些天记录到的食物：${collectFoodsForRecords(rashDays).join('、') || '暂无明显食物记录'}。`,
      '结论：目前只能帮助你回看“红疹出现时同时记录了什么”，不能直接判断诱因。',
    ].join('\n');
  }

  function collectFoodsForRecords(records) {
    const foods = [];

    for (const record of records) {
      mergeUniqueStrings(foods, record.feeding?.foods || []);
    }

    return foods;
  }

  function collectFoodsForPoopEntries(entries) {
    const foods = [];

    for (const entry of entries) {
      mergeUniqueStrings(foods, entry.foods || entry.feeding?.foods || []);
    }

    return foods;
  }

  function inferMetricRequestFromQuestion(question) {
    const source = String(question || '');

    if (isFeedingWakeQuestion(source)) {
      return [
        'milk_total',
        'night_wake_total',
        'night_wake_avg',
        'low_milk_days',
        'daily_breakdown',
      ];
    }

    if (/夜醒|晚上醒|醒几次/.test(source)) {
      return ['night_wake_total', 'night_wake_avg', 'daily_breakdown', 'food_list'];
    }

    if (/吃奶|奶量|夜奶/.test(source)) {
      return ['milk_total', 'night_feed_total', 'low_milk_days'];
    }

    if (/拉|便便|大便|排便|拉稀/.test(source)) {
      return ['poop_total', 'poop_abnormal_days', 'food_list'];
    }

    if (/红疹|疹子|皮肤/.test(source)) {
      return ['rash_days', 'food_list', 'daily_breakdown'];
    }

    return ['daily_breakdown'];
  }

  function selectRelevantRecordsForQuestion(records, question) {
    const source = String(question || '');
    let filtered = records;

    if (isFeedingWakeQuestion(source)) {
      filtered = records.filter(
        (record) =>
          Number(record.feeding?.milk_ml_total || 0) > 0 ||
          Number(record.sleep?.night_wake_count || 0) > 0
      );
    } else if (/夜醒|晚上醒|醒几次/.test(source)) {
      filtered = records.filter((record) => Number(record.sleep?.night_wake_count || 0) > 0);
    } else if (/吃奶|奶量|夜奶/.test(source)) {
      filtered = records.filter(
        (record) =>
          Number(record.feeding?.milk_ml_total || 0) > 0 ||
          Number(record.feeding?.night_feeding_count || 0) > 0
      );
    } else if (/拉|便便|大便|排便|拉稀/.test(source)) {
      filtered = records.filter(
        (record) =>
          Number(record.poop?.count || 0) > 0 ||
          record.poop?.abnormal === true ||
          (record.poop?.descriptions || []).length > 0
      );
    } else if (/红疹|疹子|皮肤/.test(source)) {
      filtered = records.filter(
        (record) => record.rash?.present || (record.rash?.locations || []).length > 0
      );
    } else if (/哭闹|大哭|一直哭/.test(source)) {
      filtered = records.filter((record) => (record.crying_events || []).length > 0);
    } else if (/就医|医院|门诊|医生/.test(source)) {
      filtered = records.filter((record) => (record.medical_visit_events || []).length > 0);
    } else if (/过敏|新食物|辅食观察/.test(source)) {
      filtered = records.filter(
        (record) => (record.allergy_food_observation_events || []).length > 0
      );
    } else if (/护理|洗澡|抚触|晒太阳/.test(source)) {
      filtered = records.filter((record) => (record.care_events || []).length > 0);
    } else if (/行为|揉眼睛|抓耳朵|眨眼/.test(source)) {
      filtered = records.filter((record) => (record.behavior_events || []).length > 0);
    } else if (/里程碑|翻身|挥手|叫爸爸|叫妈妈/.test(source)) {
      filtered = records.filter((record) => (record.milestone_events || []).length > 0);
    }

    return filtered.slice(-10);
  }

  function safeAverage(total, count) {
    if (!count) {
      return '0.0';
    }

    return (total / count).toFixed(1);
  }

  function sumRecordField(records, selector) {
    let total = 0;

    for (const record of records) {
      total += Number(selector(record) || 0);
    }

    return total;
  }

  function formatBabyProfileContextLine(profile) {
    if (!profile) {
      return '档案背景：未设置宝宝档案。';
    }

    const parts = [];
    if (profile.name) {
      parts.push(`姓名 ${profile.name}`);
    }
    if (profile.birth_date) {
      parts.push(`出生日期 ${profile.birth_date}`);
    }
    if (profile.gestational_age) {
      parts.push(`胎龄 ${profile.gestational_age}`);
    }
    return `档案背景：${parts.join('，') || '已设置，但字段较少'}。`;
  }

  function analyzeFeedingWakeRelation(
    records,
    question,
    startDate,
    endDate,
    profileLine,
    metricResult
  ) {
    const lowMilkDays = metricResult?.metrics?.low_milk_days || [];
    const dailyBreakdown = metricResult?.metrics?.daily_breakdown || [];
    const avgNightWake = metricResult?.metrics?.night_wake_avg ?? safeAverage(
      sumRecordField(records, (record) => record.sleep?.night_wake_count),
      records.length
    );
    const avgMilk = safeAverage(
      metricResult?.metrics?.milk_total ??
        sumRecordField(records, (record) => record.feeding?.milk_ml_total),
      records.length
    );
    const lowMilkHighWakeDays = lowMilkDays.filter(
      (record) => Number(record.night_wake_count || 0) >= 2
    );
    const highWakeDays = dailyBreakdown.filter((record) => Number(record.night_wake_count || 0) >= 2);

    return [
      `宝宝分析（${startDate} ~ ${endDate}）`,
      '',
      `问题：${question}`,
      profileLine,
      `最近记录 ${records.length} 天，平均奶量 ${avgMilk} ml/天，平均夜醒 ${avgNightWake} 次/天。`,
      `低奶量日（<180ml）：${lowMilkDays.length} 天，其中夜醒 >= 2 次的有 ${lowMilkHighWakeDays.length} 天。`,
      `夜醒 >= 2 次的总天数：${highWakeDays.length} 天。`,
      '结论：目前可以回看“低奶量日是否更常伴随夜醒偏多”，但样本仍然只适合做观察，不能直接判断因果。',
    ].join('\n');
  }

  function isFeedingWakeQuestion(question) {
    const source = String(question || '');
    return /吃奶|奶量|夜奶/.test(source) && /夜醒|晚上醒|醒几次/.test(source);
  }

  async function runAnalysisTool({
    chatId,
    question,
    startDate,
    endDate,
    analysisFocus,
    requiredReports,
    requiredMetrics,
  }) {
    const normalizedQuestion = String(question || '').trim();
    if (!normalizedQuestion) {
      return { ok: false, error: 'Question is empty' };
    }

    const { dateKey: today } = getCurrentTimeParts(config.assistant.timezone);
    const finalEndDate = endDate || today;
    const finalStartDate = startDate || shiftDateKey(finalEndDate, -29);

    const records = getBabyRangeRecords({ chatId, startDate: finalStartDate, endDate: finalEndDate });
    if (records.length === 0) {
      return { ok: true, result: '最近还没有可分析的宝宝记录。' };
    }

    const relevantRecords = selectRelevantRecordsForQuestion(records, normalizedQuestion);
    const babyProfile = getBabyProfile ? getBabyProfile(chatId) : null;
    const metricCatalog = typeof getBabyMetricCatalog === 'function' ? getBabyMetricCatalog() : null;

    // 获取基础指标
    const summaryMetricResult =
      typeof queryBabyMetrics === 'function'
        ? queryBabyMetrics({
            chatId,
            startDate: finalStartDate,
            endDate: finalEndDate,
            metrics: ANALYSIS_BASE_METRICS,
          })
        : null;
    const stats = buildBabyRangeStats(summaryMetricResult, records);

    // 获取专项指标 (如果 Router 没传，就内部推断一次以保证兼容)
    const metricsToQuery = (requiredMetrics && requiredMetrics.length > 0)
      ? requiredMetrics
      : inferMetricRequestFromQuestion(normalizedQuestion);

    const metricResult =
      typeof queryBabyMetrics === 'function'
        ? queryBabyMetrics({
            chatId,
            startDate: finalStartDate,
            endDate: finalEndDate,
            metrics: metricsToQuery,
          })
        : null;

    if (config.hermes.enabled) {
      try {
        const aiReply = await generateBabyAnalysisReply({
          question: normalizedQuestion,
          startDate: finalStartDate,
          endDate: finalEndDate,
          stats,
          records,
          relevantRecords,
          babyProfile,
          metricCatalog,
          metricRequest: metricsToQuery,
          summaryMetricResult,
          metricResult,
        });
        if (aiReply) {
          return { ok: true, result: aiReply };
        }
      } catch (error) {
        console.error('[Analysis Tool] AI analysis failed:', error);
      }
    }

    const fallback = getBabyAnalysisFallbackReply({
      question: normalizedQuestion,
      records,
      startDate: finalStartDate,
      endDate: finalEndDate,
      babyProfile,
      metricResult,
    });

    return { ok: true, result: fallback };
  }

  return {
    runAnalysisTool,
  };
}

module.exports = {
  createBabyAnalysisService,
};
