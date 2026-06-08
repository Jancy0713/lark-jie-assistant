function createBabyParser(deps) {
  const {
    config,
    runHermesPrompt,
    parseHermesJsonObject,
    buildTitleFromText,
    normalizeStringArray,
    normalizeNullableNumber,
    normalizeObjectArray,
    extractMlValue,
    extractNullableDecimal,
    extractCountValue,
    extractKeywordMatches,
    extractFirstKeywordMatch,
  } = deps;

  async function parseBabyRecordContent(content) {
    if (!config.hermes.babyRecordAiEnabled || !config.hermes.enabled) {
      return {
        parse_status: 'fallback',
        parse_error: config.hermes.enabled ? 'baby_ai_disabled' : 'hermes_disabled',
        payload: buildFallbackBabyParsed(content),
      };
    }

    try {
      const aiParsed = await generateBabyRecordEnrichment(content);
      if (aiParsed) {
        return {
          parse_status: 'completed',
          payload: aiParsed,
        };
      }
    } catch (error) {
      console.error('[Hermes] baby record enrichment failed:', error);
    }

    return {
      parse_status: 'fallback',
      parse_error: 'ai_unavailable_or_invalid_json',
      payload: buildFallbackBabyParsed(content),
    };
  }

  async function generateBabyRecordEnrichment(content) {
    const categories = await detectCategories(content);
    if (!categories || categories.length === 0) {
      return normalizeBabyParsedPayload({ summary: buildTitleFromText(content) }, content);
    }

    const tasks = [];
    const partialObj = {};

    categories.forEach(cat => {
      switch (cat) {
        case 'feeding':
          tasks.push(extractFeeding(content).then(res => { 
            partialObj.feeding = res; 
            if (res && res.spit_up_events) partialObj.spit_up_events = res.spit_up_events;
          }));
          break;
        case 'sleep':
          tasks.push(extractSleep(content).then(res => { partialObj.sleep = res; }));
          break;
        case 'poop':
          tasks.push(extractPoop(content).then(res => { partialObj.poop = res; }));
          break;
        case 'rash':
          tasks.push(extractRash(content).then(res => { partialObj.rash = res; }));
          break;
        case 'medical_and_vitals':
          tasks.push(extractMedicalAndVitals(content).then(res => { 
            if (!res) return;
            partialObj.vitals = res.vitals; 
            partialObj.medication = res.medication;
            partialObj.medication_events = res.medication_events;
            partialObj.abnormal_signs = res.abnormal_signs;
            partialObj.symptoms = res.symptoms;
            partialObj.symptom_events = res.symptom_events;
            partialObj.vaccinations = res.vaccinations;
            partialObj.medical_visit_events = res.medical_visit_events;
            partialObj.allergy_food_observation_events = res.allergy_food_observation_events;
            partialObj.measurement_events = res.measurement_events;
          }));
          break;
        case 'daily_care_and_mood':
          tasks.push(extractDailyCareAndMood(content).then(res => {
            if (!res) return;
            partialObj.mood = res.mood;
            partialObj.activity = res.activity;
            partialObj.care_events = res.care_events;
            partialObj.crying_events = res.crying_events;
            partialObj.bedtime_routine_events = res.bedtime_routine_events;
            partialObj.behavior_events = res.behavior_events;
            partialObj.milestone_events = res.milestone_events;
            partialObj.urine_events = res.urine_events;
            partialObj.questions = res.questions;
          }));
          break;
      }
    });

    console.log('[Baby Parser] detected categories:', categories);
    await Promise.allSettled(tasks);
    console.log('[Baby Parser] all extraction tasks settled');

    partialObj.summary = await extractSummary(content);

    return normalizeBabyParsedPayload(partialObj, content);
  }

  async function extractSummary(content) {
    const prompt = [
      '你是一个总结助手，请用1到2句话（中文，不要特殊标点和换行）总结以下记录：',
      content
    ].join('\n');
    const out = await runHermesPrompt(prompt);
    return out ? String(out).replace(/['"]/g, '').trim() : buildTitleFromText(content);
  }

  async function detectCategories(content) {
    const prompt = [
      '你是一个分类检测器。请分析以下自然语言记录，判断它包含哪些维度的信息。',
      '只返回一个严格的 JSON 字符串数组，不要包含其他任何文本。即使只有1个元素也要放在数组中。如没意义，返回 []。',
      '可选的分类标签限定为以下6个字符串：',
      '"feeding": 吃奶、喝奶、【亲喂】、喂母乳、喝水、辅食（面条、牛肝菌、肉末、米粉等）、喂养相关、吐奶',
      '"sleep": 睡觉、午睡、黑夜觉、夜醒、睡前安抚、起床',
      '"poop": 排便、【拉了一次】、拉了、拉粑粑、换大便尿布、大便频率/颜色/性状',
      '"rash": 起红疹、湿疹、红屁股等皮肤问题',
      '"medical_and_vitals": 发烧、量体温、打针用药、身高体重、看病过敏等',
      '"daily_care_and_mood": 洗澡、刷牙、情绪、活动玩耍、哭闹、单纯小便尿布、新技能【里程碑】（如学会翻身、漱口、吐水、爬行、走路）',
      '',
      '示例：["feeding", "poop"]',
      '',
      '记录：',
      content
    ].join('\n');

    const rawOutput = await runHermesPrompt(prompt);
    let parsed = null;
    try {
      if (rawOutput) {
        const match = rawOutput.match(/\[[\s\S]*\]/);
        if (match) {
          parsed = JSON.parse(match[0]);
        }
      }
    } catch (e) {
      console.error('[Baby Parser] Categories parse error:', e);
    }
    return Array.isArray(parsed) ? parsed : [];
  }

  async function extractFeeding(content) {
    const prompt = [
      '请仅提取和【喂养(Feeding)】相关的信息，整理成 JSON 格式。',
      '只输出 JSON，不要输出代码块，不要附加解释。',
      'JSON 结构必须为：',
      '{"milk_ml_total":null,"foods":[],"water_ml_total":null,"night_feeding_count":null,"breast_feeding_count":null,"breast_feeding_duration_mins":null,"notes":[],"spit_up_events":[{"time":"","amount":"","after_feeding_minutes":null,"notes":""}],"sessions":[{"time":"","type":"","amount_ml":null,"item":"","notes":""}]}',
      '要求：',
      '0. 【时间格式规则】如果含有明确钟点，`time` 字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '1. 若提到具体时间（如“早上”、“11:30”、“中午”、“夜里两点”），绝对必须写入 `sessions` 数组中，`time` 填入具体描述，并提取单次行为，不要只给总和！',
      '2. 【重要】亲喂识别：对于母乳亲喂（含“亲喂”、“喂母乳”），必须提取单次亲喂记录到 sessions 中（type="breast_milk"），同时汇总次数到 breast_feeding_count，总时长到 breast_feeding_duration_mins。',
      '3. 【重要】辅食（food）识别：包括面条、米粉、主食及各种配菜（鱼、肉末、细菌、蔬菜等）。只要提到进食了非奶类食物，sessions 里的 type 必须标记为 "food"，并将名称写入 item 中。',
      '4. 【重要】饮水统计：如果涉及喝水，请务必提取 ml 数并汇总到 `water_ml_total`。若提到“喝了50ml水”，则汇总 50。',
      '5. 未提到保持 null 或空数组，不编造。',
      '6. 请严格限制 sessions 里的 `type` 字段，只能从这几个值中选取：["breast_milk", "milk_bottle", "water", "food", "other"]。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  async function extractSleep(content) {
    const prompt = [
      '请仅提取和【睡眠(Sleep)】相关的信息，整理成 JSON 格式。',
      '只输出 JSON，不要输出代码块。',
      '结构为：',
      '{',
      '  "nap_count": 整数。当前输入中提到的白天小睡总次数。若提到了一段午睡则填 1。若未提及任何睡眠则填 null。',
      '  "night_wake_count": 整数。昨晚夜醒总次数（如醒了3次填 3）。',
      '  "sleep_quality":"",',
      '  "notes":[],',
      '  "sessions":[{"type":"","start_time":"","end_time":"","duration_minutes":null,"quality":"","notes":""}],',
      '  "wake_actions":[{"time":"","action":"","duration_minutes":null,"notes":""}]',
      '}',
      '要求：',
      '0. 【时间格式规则】如果含有明确钟点，`time` 等字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '1. 若提到具体时间段或节点，务必填入 sessions 和 wake_actions。不要编造数据。',
      '2. 【重要】夜醒计数：`night_wake_count` 应当基于文中提到的夜间醒来次数（如“醒了3次”或列举了3个夜间醒来时间点）进行统计。',
      '3. 请严格限制 sessions 里的 `type` 字段，只能选择：["nap" (白天的觉/小睡/午休/下午觉), "night_sleep" (夜间睡眠), "night_wake" (夜间醒来), "other"]。',
      '4. 【重要】起床识别：如果提到“早上8:15起床”，请在 wake_actions 中记录时间 "08:15"，action 为 "起床"。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  async function extractPoop(content) {
    const prompt = [
      '请仅提取和【排便(Poop)】相关的信息，整理成 JSON 格式。',
      '只输出 JSON，不要输出代码块。',
      '结构为：',
      '{"count":null,"descriptions":[],"abnormal":null,"events":[{"time":"","texture":"","color":"","abnormal":null,"notes":""}]}',
      '要求：',
      '1. 【时间格式规则】如果含有明确钟点，`time` 字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '2. 【重要】次数统计：若文中提到“拉了一次”、“排便”、“拉了”、“拉粑粑”或“排便中等量”，`count` 字段必须填写对应的数字（如 1）。绝对不要在有排便事实时保留 count 为 null。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  async function extractRash(content) {
    const prompt = [
      '请仅提取和【红疹/皮肤(Rash)】相关的信息，整理成 JSON 格式。',
      '只输出 JSON。',
      '结构：',
      '{"present":null,"locations":[],"descriptions":[],"events":[{"time":"","location":"","severity":"","description":""}]}',
      '要求：',
      '1. 【时间格式规则】如果含有明确钟点，`time` 字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  async function extractMedicalAndVitals(content) {
    const prompt = [
      '请仅提取和【医疗与体征(Medical)】相关的信息，整理成 JSON 格式。',
      '只输出 JSON。',
      '结构：',
      '{"medication":[],"medication_events":[{"time":"","name":"","dose":"","unit":"","reason":"","notes":""}],"abnormal_signs":[],"vitals":{"temperature_c":null,"weight_kg":null,"events":[{"time":"","temperature_c":null,"notes":""}]},"symptoms":[],"symptom_events":[{"time":"","symptom":"","severity":"","notes":""}],"vaccinations":[{"date":"","time":"","name":"","dose":"","site":"","reaction":"","notes":""}],"measurement_events":[{"date":"","time":"","weight_kg":null,"height_cm":null,"head_circumference_cm":null,"notes":""}],"medical_visit_events":[{"date":"","time":"","hospital":"","department":"","reason":"","doctor_advice":"","diagnosis_text":"","notes":""}],"allergy_food_observation_events":[{"date":"","time":"","food":"","is_new_food":null,"reaction":"","severity":"","notes":""}]}',
      '要求：',
      '1. 【时间格式规则】如果含有明确钟点，`time` 字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  async function extractDailyCareAndMood(content) {
    const prompt = [
      '请提取和【日常、情绪与里程碑】相关信息，整理成 JSON。',
      '只输出 JSON。',
      '结构：',
      '{"mood":{"tags":[],"notes":[]},"activity":[],"questions":[],"urine_events":[{"time":"","count":null,"amount":"","color":"","odor":"","notes":""}],"care_events":[{"time":"","type":"","product_name":"","brand":"","body_part":"","duration_minutes":null,"notes":""}],"crying_events":[{"time":"","duration_minutes":null,"severity":"","suspected_reason_observed":"","resolved_by":"","notes":""}],"bedtime_routine_events":[{"time":"","steps":[],"duration_minutes":null,"notes":""}],"behavior_events":[{"time":"","behavior":"","count":null,"duration_minutes":null,"severity":"","context":"","notes":""}],"milestone_events":[{"date":"","type":"","skill":"","first_time":null,"notes":""}]}',
      '要求：',
      '1. 【时间格式规则】如果含有明确钟点，`time` 字段统一转为 HH:mm（如 11:30，绝不要带日期）；若只有模糊时段，填“早上/中午/下午/晚上/深夜”。',
      '2. 【重要】护理与里程碑识别：',
      '   - 刷牙、洗脸、洗澡 记录在 `care_events` 中，类型（type）填具体名称。',
      '   - 漱口、吐水、翻身、说话、走路 等第一次学会的新技能记录在 `milestone_events` 中，并设置 `first_time`。',
      '   - 哭闹记录在 `crying_events`。',
      '',
      '记录：',
      content
    ].join('\n');
    return parseHermesJsonObject(await runHermesPrompt(prompt)) || {};
  }

  function buildFallbackBabyParsed(content) {
    const text = String(content || '').trim();

    return normalizeBabyParsedPayload(
      {
        summary: buildTitleFromText(text),
        feeding: {
          milk_ml_total: extractMlValue(text, /(喝奶|奶|奶量)[^\d]{0,8}(\d{2,4})\s*ml/i),
          foods: extractKeywordMatches(text, [
            '米粉',
            '辅食',
            '鸡蛋',
            '牛油果',
            '香蕉',
            '苹果',
            '南瓜',
            '粥',
            '面条',
          ]),
          water_ml_total: extractMlValue(text, /(喝水|水)[^\d]{0,8}(\d{2,4})\s*ml/i),
          night_feeding_count: extractCountValue(
            text,
            /(夜里|夜奶|晚上吃奶)[^\d]{0,8}(\d+)\s*次/i
          ),
          breast_feeding_count: extractCountValue(
            text,
            /(亲喂|喂母乳)[^\d]{0,8}(\d+)\s*次/i
          ),
          breast_feeding_duration_mins: extractNullableDecimal(
            text,
            /(亲喂|喂母乳)[^\d]{0,12}?(\d+)\s*分钟/i
          ),
          notes: [],
          sessions: [],
        },
        sleep: {
          nap_count: extractCountValue(text, /(午睡|白天睡|睡了)[^\d]{0,8}(\d+)\s*(觉|次)/i),
          night_wake_count: extractCountValue(text, /(夜醒|晚上醒|醒了)[^\d]{0,8}(\d+)\s*次/i),
          sleep_quality: extractSleepQuality(text),
          notes: [],
          sessions: [],
        },
        poop: {
          count: extractCountValue(text, /(拉|便便|大便|粑粑)[^\d]{0,8}(\d+)\s*次/i),
          descriptions: extractKeywordMatches(text, [
            '偏稀',
            '稀',
            '干',
            '成型',
            '发绿',
            '发黄',
            '正常',
          ]),
          abnormal: /(偏稀|稀|便秘|带血|异常)/i.test(text) ? true : null,
          events: [],
        },
        rash: {
          present: /疹|红点|红疹/i.test(text) ? true : null,
          locations: extractKeywordMatches(text, [
            '脖子',
            '脸上',
            '背上',
            '屁股',
            '肚子',
            '腿上',
            '手上',
          ]),
          descriptions: extractKeywordMatches(text, ['小红疹', '发红', '轻微', '明显']),
          events: [],
        },
        mood: {
          tags: extractKeywordMatches(text, ['开心', '烦躁', '哭闹', '精神好', '精神一般', '兴奋']),
          notes: [],
        },
        activity: extractKeywordMatches(text, ['玩了', '出门', '散步', '洗澡', '爬', '翻身']),
        medication: extractKeywordMatches(text, ['药', '益生菌', '维生素', '退烧药', '药膏']),
        medication_events: [],
        abnormal_signs: extractKeywordMatches(text, ['发烧', '腹泻', '红疹', '咳嗽', '吐奶', '便秘']),
        questions: [],
        vitals: {
          temperature_c: extractNullableDecimal(text, /(体温)[^\d]{0,6}(\d{2}(?:\.\d)?)/i),
          weight_kg: extractNullableDecimal(text, /(体重)[^\d]{0,6}(\d{1,2}(?:\.\d)?)/i),
          events: [],
        },
        symptoms: extractKeywordMatches(text, ['咳嗽', '流鼻涕', '吐奶', '鼻塞', '腹泻', '便秘']),
        symptom_events: [],
        spit_up_events: /吐奶/.test(text)
          ? [{ time: '', amount: '', after_feeding_minutes: null, notes: '原文提到吐奶' }]
          : [],
        vaccinations: buildFallbackVaccinations(text),
        urine_events: buildFallbackUrineEvents(text),
        measurement_events: buildFallbackMeasurementEvents(text),
        medical_visit_events: buildFallbackMedicalVisitEvents(text),
        allergy_food_observation_events: buildFallbackAllergyFoodObservationEvents(text),
        care_events: buildFallbackCareEvents(text),
        crying_events: buildFallbackCryingEvents(text),
        bedtime_routine_events: buildFallbackBedtimeRoutineEvents(text),
        behavior_events: buildFallbackBehaviorEvents(text),
        milestone_events: buildFallbackMilestoneEvents(text),
        attachments: [],
        tags: [],
      },
      text
    );
  }

  function normalizeBabyParsedPayload(parsed, rawText) {
    const feeding = parsed.feeding || {};
    const sleep = parsed.sleep || {};
    const poop = parsed.poop || {};
    const rash = parsed.rash || {};
    const mood = parsed.mood || {};
    const vitals = parsed.vitals || {};
    const sleepWakeActions = sleep.wake_actions || [];

    return {
      summary: String(parsed.summary || '').trim() || buildTitleFromText(rawText),
      feeding: {
        milk_ml_total: normalizeNullableNumber(feeding.milk_ml_total),
        foods: normalizeStringArray(feeding.foods, 10),
        water_ml_total: normalizeNullableNumber(feeding.water_ml_total),
        night_feeding_count: normalizeNullableNumber(feeding.night_feeding_count),
        breast_feeding_count: normalizeNullableNumber(feeding.breast_feeding_count),
        breast_feeding_duration_mins: normalizeNullableNumber(feeding.breast_feeding_duration_mins),
        notes: normalizeStringArray(feeding.notes, 10),
        sessions: normalizeBabyFeedingSessions(feeding.sessions),
      },
      sleep: {
        nap_count: normalizeNullableNumber(sleep.nap_count),
        night_wake_count: normalizeNullableNumber(sleep.night_wake_count),
        sleep_quality: String(sleep.sleep_quality || '').trim(),
        notes: normalizeStringArray(sleep.notes, 10),
        sessions: normalizeBabySleepSessions(sleep.sessions),
        wake_actions: normalizeBabyWakeActions(sleepWakeActions),
      },
      poop: {
        count: normalizeNullableNumber(poop.count),
        descriptions: normalizeStringArray(poop.descriptions, 10),
        abnormal: typeof poop.abnormal === 'boolean' ? poop.abnormal : null,
        events: normalizeBabyPoopEvents(poop.events),
      },
      rash: {
        present: typeof rash.present === 'boolean' ? rash.present : null,
        locations: normalizeStringArray(rash.locations, 10),
        descriptions: normalizeStringArray(rash.descriptions, 10),
        events: normalizeBabyRashEvents(rash.events),
      },
      mood: {
        tags: normalizeStringArray(mood.tags, 10),
        notes: normalizeStringArray(mood.notes, 10),
      },
      activity: normalizeStringArray(parsed.activity, 10),
      medication: normalizeStringArray(parsed.medication, 10),
      medication_events: normalizeBabyMedicationEvents(parsed.medication_events),
      abnormal_signs: normalizeStringArray(parsed.abnormal_signs, 10),
      questions: normalizeStringArray(parsed.questions, 10),
      vitals: {
        temperature_c: normalizeNullableNumber(vitals.temperature_c),
        weight_kg: normalizeNullableNumber(vitals.weight_kg),
        events: normalizeBabyVitalEvents(vitals.events),
      },
      symptoms: normalizeStringArray(parsed.symptoms, 10),
      symptom_events: normalizeBabySymptomEvents(parsed.symptom_events),
      spit_up_events: normalizeBabySpitUpEvents(parsed.spit_up_events),
      vaccinations: normalizeBabyVaccinations(parsed.vaccinations),
      urine_events: normalizeBabyUrineEvents(parsed.urine_events),
      measurement_events: normalizeBabyMeasurementEvents(parsed.measurement_events),
      medical_visit_events: normalizeBabyMedicalVisitEvents(parsed.medical_visit_events),
      allergy_food_observation_events: normalizeBabyAllergyFoodObservationEvents(
        parsed.allergy_food_observation_events
      ),
      care_events: normalizeBabyCareEvents(parsed.care_events),
      crying_events: normalizeBabyCryingEvents(parsed.crying_events),
      bedtime_routine_events: normalizeBabyBedtimeRoutineEvents(parsed.bedtime_routine_events),
      behavior_events: normalizeBabyBehaviorEvents(parsed.behavior_events),
      milestone_events: normalizeBabyMilestoneEvents(parsed.milestone_events),
      attachments: normalizeObjectArray(parsed.attachments, 10),
      tags: normalizeStringArray(parsed.tags, 10),
    };
  }

  function parseBabyStandardInput(content) {
    const segments = splitStandardInputSegments(content);
    const fieldMap = {};

    for (const segment of segments) {
      const index = segment.indexOf(':') >= 0 ? segment.indexOf(':') : segment.indexOf('：');
      if (index === -1) {
        continue;
      }

      const rawKey = segment.slice(0, index).trim();
      const rawValue = segment.slice(index + 1).trim();
      if (!rawKey) {
        continue;
      }

      fieldMap[normalizeStandardFieldKey(rawKey)] = rawValue;
    }

    const errors = [];
    const dateKey = normalizeDateKey(fieldMap.date || fieldMap.date_key || '');
    if ((fieldMap.date || fieldMap.date_key) && !dateKey) {
      errors.push('日期格式不正确，应为 YYYY-MM-DD');
    }

    const record = normalizeBabyParsedPayload(
      {
        summary: String(fieldMap.summary || fieldMap.摘要 || '标准化宝宝记录').trim(),
        feeding: {
          milk_ml_total: readStandardNumber(fieldMap, ['milk_ml_total', '奶量ml', '奶量'], errors, '奶量ml'),
          foods: readStandardList(fieldMap, ['foods', '食物', '辅食']),
          water_ml_total: readStandardNumber(
            fieldMap,
            ['water_ml_total', '喝水ml', '饮水ml'],
            errors,
            '喝水ml'
          ),
          night_feeding_count: readStandardNumber(
            fieldMap,
            ['night_feeding_count', '夜奶次数'],
            errors,
            '夜奶次数'
          ),
          breast_feeding_count: readStandardNumber(
            fieldMap,
            ['breast_feeding_count', '亲喂次数'],
            errors,
            '亲喂次数'
          ),
          breast_feeding_duration_mins: readStandardNumber(
            fieldMap,
            ['breast_feeding_duration_mins', '亲喂时长', '亲喂时长分钟'],
            errors,
            '亲喂时长'
          ),
          notes: readStandardList(fieldMap, ['feeding_notes', '喂养备注']),
          sessions: readStandardFeedingSessions(readStandardValue(fieldMap, ['feeding_sessions', '喂养记录'])),
        },
        sleep: {
          nap_count: readStandardNumber(
            fieldMap,
            ['nap_count', '白天小睡次数', '午睡次数'],
            errors,
            '白天小睡次数'
          ),
          night_wake_count: readStandardNumber(fieldMap, ['night_wake_count', '夜醒次数'], errors, '夜醒次数'),
          sleep_quality: String(fieldMap.sleep_quality || fieldMap.睡眠评价 || '').trim(),
          notes: readStandardList(fieldMap, ['sleep_notes', '睡眠备注']),
          sessions: readStandardSleepSessions(readStandardValue(fieldMap, ['sleep_sessions', '睡眠记录'])),
          wake_actions: readStandardWakeActions(
            readStandardValue(fieldMap, ['wake_actions', '夜醒处理', '夜醒处理记录'])
          ),
        },
        poop: {
          count: readStandardNumber(fieldMap, ['poop_count', '排便次数'], errors, '排便次数'),
          descriptions: readStandardList(fieldMap, ['poop_descriptions', '排便描述']),
          abnormal: readStandardBoolean(fieldMap, ['poop_abnormal', '排便异常']),
          events: readStandardPoopEvents(readStandardValue(fieldMap, ['poop_events', '排便事件'])),
        },
        rash: {
          present: readStandardBoolean(fieldMap, ['rash_present', '红疹']),
          locations: readStandardList(fieldMap, ['rash_locations', '红疹部位']),
          descriptions: readStandardList(fieldMap, ['rash_descriptions', '红疹描述']),
          events: readStandardRashEvents(readStandardValue(fieldMap, ['rash_events', '红疹事件'])),
        },
        mood: {
          tags: readStandardList(fieldMap, ['mood_tags', '情绪']),
          notes: readStandardList(fieldMap, ['mood_notes', '情绪备注']),
        },
        activity: readStandardList(fieldMap, ['activity', '活动']),
        medication: readStandardList(fieldMap, ['medication', '用药']),
        medication_events: readStandardMedicationEvents(
          readStandardValue(fieldMap, ['medication_events', '用药事件'])
        ),
        abnormal_signs: readStandardList(fieldMap, ['abnormal_signs', '异常']),
        questions: readStandardList(fieldMap, ['questions', '问题']),
        vitals: {
          temperature_c: readStandardNumber(fieldMap, ['temperature_c', '体温'], errors, '体温'),
          weight_kg: readStandardNumber(fieldMap, ['weight_kg', '体重kg', '体重'], errors, '体重kg'),
          events: readStandardVitalEvents(readStandardValue(fieldMap, ['vital_events', '体温事件', '体征事件'])),
        },
        symptoms: readStandardList(fieldMap, ['symptoms', '症状']),
        symptom_events: readStandardSymptomEvents(readStandardValue(fieldMap, ['symptom_events', '症状事件'])),
        spit_up_events: readStandardSpitUpEvents(readStandardValue(fieldMap, ['spit_up_events', '吐奶事件'])),
        vaccinations: readStandardVaccinations(
          readStandardValue(fieldMap, ['vaccinations', '疫苗记录', '接种记录'])
        ),
        urine_events: readStandardUrineEvents(
          readStandardValue(fieldMap, ['urine_events', '排尿事件', '尿布事件'])
        ),
        measurement_events: readStandardMeasurementEvents(
          readStandardValue(fieldMap, ['measurement_events', '测量事件', '身体测量'])
        ),
        medical_visit_events: readStandardMedicalVisitEvents(
          readStandardValue(fieldMap, ['medical_visit_events', '就医事件', '门诊记录'])
        ),
        allergy_food_observation_events: readStandardAllergyFoodObservationEvents(
          readStandardValue(fieldMap, ['allergy_food_observation_events', '过敏观察事件', '食物观察事件'])
        ),
        care_events: readStandardCareEvents(
          readStandardValue(fieldMap, ['care_events', '护理事件'])
        ),
        crying_events: readStandardCryingEvents(
          readStandardValue(fieldMap, ['crying_events', '哭闹事件'])
        ),
        bedtime_routine_events: readStandardBedtimeRoutineEvents(
          readStandardValue(fieldMap, ['bedtime_routine_events', '睡前流程事件'])
        ),
        behavior_events: readStandardBehaviorEvents(
          readStandardValue(fieldMap, ['behavior_events', '行为事件'])
        ),
        milestone_events: readStandardMilestoneEvents(
          readStandardValue(fieldMap, ['milestone_events', '里程碑事件'])
        ),
        attachments: [],
        tags: readStandardList(fieldMap, ['tags', '标签']),
      },
      content
    );

    return {
      errors,
      payload: {
        date_key: dateKey,
        record,
      },
    };
  }

  function normalizeBabyFeedingSessions(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      type: String(item.type || '').trim(),
      amount_ml: normalizeNullableNumber(item.amount_ml),
      item: String(item.item || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabySleepSessions(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      type: String(item.type || '').trim(),
      start_time: String(item.start_time || '').trim(),
      end_time: String(item.end_time || '').trim(),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      quality: String(item.quality || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyWakeActions(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      action: String(item.action || '').trim(),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyPoopEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      texture: String(item.texture || '').trim(),
      color: String(item.color || '').trim(),
      abnormal: typeof item.abnormal === 'boolean' ? item.abnormal : null,
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyRashEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      location: String(item.location || '').trim(),
      severity: String(item.severity || '').trim(),
      description: String(item.description || '').trim(),
    }));
  }

  function normalizeBabyVaccinations(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      date: String(item.date || '').trim(),
      time: String(item.time || '').trim(),
      name: String(item.name || '').trim(),
      dose: String(item.dose || '').trim(),
      site: String(item.site || '').trim(),
      reaction: String(item.reaction || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyMedicationEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      name: String(item.name || '').trim(),
      dose: String(item.dose || '').trim(),
      unit: String(item.unit || '').trim(),
      reason: String(item.reason || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyVitalEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      temperature_c: normalizeNullableNumber(item.temperature_c),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabySymptomEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      symptom: String(item.symptom || '').trim(),
      severity: String(item.severity || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabySpitUpEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      amount: String(item.amount || '').trim(),
      after_feeding_minutes: normalizeNullableNumber(item.after_feeding_minutes),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyUrineEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      count: normalizeNullableNumber(item.count),
      amount: String(item.amount || '').trim(),
      color: String(item.color || '').trim(),
      odor: String(item.odor || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyMeasurementEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      date: String(item.date || '').trim(),
      time: String(item.time || '').trim(),
      weight_kg: normalizeNullableNumber(item.weight_kg),
      height_cm: normalizeNullableNumber(item.height_cm),
      head_circumference_cm: normalizeNullableNumber(item.head_circumference_cm),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyMedicalVisitEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      date: String(item.date || '').trim(),
      time: String(item.time || '').trim(),
      hospital: String(item.hospital || '').trim(),
      department: String(item.department || '').trim(),
      reason: String(item.reason || '').trim(),
      doctor_advice: String(item.doctor_advice || '').trim(),
      diagnosis_text: String(item.diagnosis_text || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyAllergyFoodObservationEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      date: String(item.date || '').trim(),
      time: String(item.time || '').trim(),
      food: String(item.food || '').trim(),
      is_new_food: typeof item.is_new_food === 'boolean' ? item.is_new_food : readBooleanLike(item.is_new_food),
      reaction: String(item.reaction || '').trim(),
      severity: String(item.severity || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyCareEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      type: String(item.type || '').trim(),
      product_name: String(item.product_name || '').trim(),
      brand: String(item.brand || '').trim(),
      body_part: String(item.body_part || '').trim(),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyCryingEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      severity: String(item.severity || '').trim(),
      suspected_reason_observed: String(item.suspected_reason_observed || '').trim(),
      resolved_by: String(item.resolved_by || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyBedtimeRoutineEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      steps: normalizeStringArray(item.steps, 10),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyBehaviorEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      time: String(item.time || '').trim(),
      behavior: String(item.behavior || '').trim(),
      count: normalizeNullableNumber(item.count),
      duration_minutes: normalizeNullableNumber(item.duration_minutes),
      severity: String(item.severity || '').trim(),
      context: String(item.context || '').trim(),
      notes: String(item.notes || '').trim(),
    }));
  }

  function normalizeBabyMilestoneEvents(value) {
    return normalizeObjectArray(value, 20).map((item) => ({
      date: String(item.date || '').trim(),
      type: String(item.type || '').trim(),
      skill: String(item.skill || '').trim(),
      first_time:
        typeof item.first_time === 'boolean' ? item.first_time : readBooleanLike(item.first_time),
      notes: String(item.notes || '').trim(),
    }));
  }

  function splitStandardInputSegments(content) {
    return String(content || '')
      .split(/[\n；;]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function normalizeStandardFieldKey(key) {
    return String(key || '').trim().toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
  }

  function normalizeDateKey(value) {
    const text = String(value || '').trim();
    if (!text) {
      return '';
    }

    const normalized = text.replace(/\//g, '-');
    return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : '';
  }

  function readStandardNumber(fieldMap, keys, errors, label) {
    const rawValue = readStandardValue(fieldMap, keys);
    if (rawValue === '') {
      return null;
    }

    const value = Number(rawValue);
    if (Number.isFinite(value)) {
      return value;
    }

    errors.push(`${label} 必须是数字`);
    return null;
  }

  function readStandardBoolean(fieldMap, keys) {
    const rawValue = readStandardValue(fieldMap, keys).toLowerCase();
    if (!rawValue) {
      return null;
    }

    if (['有', '是', 'true', '1', 'yes'].includes(rawValue)) {
      return true;
    }

    if (['无', '否', 'false', '0', 'no'].includes(rawValue)) {
      return false;
    }

    return null;
  }

  function readStandardList(fieldMap, keys) {
    const rawValue = readStandardValue(fieldMap, keys);
    if (!rawValue) {
      return [];
    }

    return String(rawValue)
      .split(/[、,，|]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function readStandardValue(fieldMap, keys) {
    for (const key of keys) {
      const normalizedKey = normalizeStandardFieldKey(key);
      if (Object.prototype.hasOwnProperty.call(fieldMap, normalizedKey)) {
        return String(fieldMap[normalizedKey] || '').trim();
      }
    }

    return '';
  }

  function readStandardFeedingSessions(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        type: String(item.type || item.类型 || '').trim(),
        amount_ml: normalizeNullableNumber(item.amount_ml || item.ml || item.毫升),
        item: String(item.item || item.食物 || item.项目 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardSleepSessions(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        type: String(item.type || item.类型 || '').trim(),
        start_time: String(item.start_time || item.开始 || '').trim(),
        end_time: String(item.end_time || item.结束 || '').trim(),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        quality: String(item.quality || item.质量 || item.评价 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardPoopEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        texture: String(item.texture || item.性状 || '').trim(),
        color: String(item.color || item.颜色 || '').trim(),
        abnormal: readBooleanLike(item.abnormal || item.异常),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardRashEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        location: String(item.location || item.部位 || item.位置 || '').trim(),
        severity: String(item.severity || item.程度 || '').trim(),
        description: String(item.description || item.描述 || '').trim(),
      };
    });
  }

  function readStandardVaccinations(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        date: String(item.date || item.日期 || '').trim(),
        time: String(item.time || item.时间 || '').trim(),
        name: String(item.name || item.疫苗 || item.名称 || '').trim(),
        dose: String(item.dose || item.剂次 || '').trim(),
        site: String(item.site || item.部位 || '').trim(),
        reaction: String(item.reaction || item.反应 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardWakeActions(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        action: String(item.action || item.处理 || '').trim(),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardMedicationEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        name: String(item.name || item.药物 || item.名称 || '').trim(),
        dose: String(item.dose || item.剂量 || '').trim(),
        unit: String(item.unit || item.单位 || '').trim(),
        reason: String(item.reason || item.原因 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardVitalEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        temperature_c: normalizeNullableNumber(item.temperature_c || item.体温),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardSymptomEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        symptom: String(item.symptom || item.症状 || '').trim(),
        severity: String(item.severity || item.程度 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardSpitUpEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        amount: String(item.amount || item.量 || '').trim(),
        after_feeding_minutes: normalizeNullableNumber(
          item.after_feeding_minutes || item.喂后分钟 || item.分钟
        ),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardUrineEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        count: normalizeNullableNumber(item.count || item.次数),
        amount: String(item.amount || item.量 || '').trim(),
        color: String(item.color || item.颜色 || '').trim(),
        odor: String(item.odor || item.气味 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardMeasurementEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        date: String(item.date || item.日期 || '').trim(),
        time: String(item.time || item.时间 || '').trim(),
        weight_kg: normalizeNullableNumber(item.weight_kg || item.体重kg || item.体重),
        height_cm: normalizeNullableNumber(item.height_cm || item.身高cm || item.身高),
        head_circumference_cm: normalizeNullableNumber(
          item.head_circumference_cm || item.头围cm || item.头围
        ),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardMedicalVisitEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        date: String(item.date || item.日期 || '').trim(),
        time: String(item.time || item.时间 || '').trim(),
        hospital: String(item.hospital || item.医院 || '').trim(),
        department: String(item.department || item.科室 || '').trim(),
        reason: String(item.reason || item.原因 || '').trim(),
        doctor_advice: String(item.doctor_advice || item.医嘱 || '').trim(),
        diagnosis_text: String(item.diagnosis_text || item.诊断 || item.诊断文本 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardAllergyFoodObservationEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        date: String(item.date || item.日期 || '').trim(),
        time: String(item.time || item.时间 || '').trim(),
        food: String(item.food || item.食物 || '').trim(),
        is_new_food: readBooleanLike(item.is_new_food || item.是否新食物 || item.新食物),
        reaction: String(item.reaction || item.反应 || '').trim(),
        severity: String(item.severity || item.程度 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardCareEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        type: String(item.type || item.类型 || '').trim(),
        product_name: String(item.product_name || item.产品 || item.产品名 || '').trim(),
        brand: String(item.brand || item.品牌 || '').trim(),
        body_part: String(item.body_part || item.部位 || '').trim(),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardCryingEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        severity: String(item.severity || item.程度 || '').trim(),
        suspected_reason_observed: String(
          item.suspected_reason_observed || item.观察原因 || item.疑似原因 || ''
        ).trim(),
        resolved_by: String(item.resolved_by || item.缓解方式 || item.如何安抚 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardBedtimeRoutineEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        steps: readInlineList(item.steps || item.步骤 || ''),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardBehaviorEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        time: String(item.time || item.时间 || '').trim(),
        behavior: String(item.behavior || item.行为 || '').trim(),
        count: normalizeNullableNumber(item.count || item.次数),
        duration_minutes: normalizeNullableNumber(item.duration_minutes || item.分钟 || item.时长),
        severity: String(item.severity || item.程度 || '').trim(),
        context: String(item.context || item.场景 || '').trim(),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function readStandardMilestoneEvents(rawValue) {
    return splitStructuredEventEntries(rawValue).map((entry) => {
      const item = parseInlineObject(entry);
      return {
        date: String(item.date || item.日期 || '').trim(),
        type: String(item.type || item.类型 || '').trim(),
        skill: String(item.skill || item.技能 || item.里程碑 || '').trim(),
        first_time: readBooleanLike(item.first_time || item.第一次),
        notes: String(item.notes || item.备注 || '').trim(),
      };
    });
  }

  function splitStructuredEventEntries(rawValue) {
    const text = String(rawValue || '').trim();
    if (!text) {
      return [];
    }

    return text
      .split(/\s*\|\s*/)
      .map((entry) => entry.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  function parseInlineObject(entry) {
    const result = {};
    const parts = String(entry || '')
      .split(/\s*,\s*/)
      .map((part) => part.trim())
      .filter(Boolean);

    for (const part of parts) {
      const index = part.indexOf(':') >= 0 ? part.indexOf(':') : part.indexOf('：');
      if (index === -1) {
        continue;
      }

      const key = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      if (!key) {
        continue;
      }

      result[key] = value;
    }

    return result;
  }

  function readBooleanLike(value) {
    const rawValue = String(value || '').trim().toLowerCase();
    if (!rawValue) {
      return null;
    }

    if (['有', '是', 'true', '1', 'yes'].includes(rawValue)) {
      return true;
    }

    if (['无', '否', 'false', '0', 'no'].includes(rawValue)) {
      return false;
    }

    return null;
  }

  function readInlineList(value) {
    return String(value || '')
      .split(/[、,，/]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 10);
  }

  function extractSleepQuality(text) {
    const source = String(text || '');

    if (/睡得好|睡得不错|睡得挺好/.test(source)) {
      return '较好';
    }

    if (/睡得不好|睡不安稳|频繁醒/.test(source)) {
      return '较差';
    }

    return '';
  }

  function buildFallbackVaccinations(text) {
    const source = String(text || '');
    if (!/疫苗|接种/.test(source)) {
      return [];
    }

    return [
      {
        date: '',
        time: '',
        name: extractFirstKeywordMatch(source, [
          '乙肝',
          '脊灰',
          '百白破',
          '五联',
          '十三价',
          '麻腮风',
          '流感',
          '水痘',
        ]),
        dose: '',
        site: extractFirstKeywordMatch(source, ['左臂', '右臂', '左腿', '右腿']),
        reaction: extractFirstKeywordMatch(source, ['发烧', '哭闹', '红肿', '精神差']),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackUrineEvents(text) {
    const source = String(text || '');
    if (!/尿布|小便|尿尿|排尿/.test(source)) {
      return [];
    }

    return [
      {
        time: '',
        count: extractCountValue(source, /(尿布|小便|尿尿|排尿)[^\d]{0,8}(\d+)\s*次/i),
        amount: extractFirstKeywordMatch(source, ['很多', '较多', '很满', '一般', '较少']),
        color: extractFirstKeywordMatch(source, ['偏黄', '发黄', '清亮', '正常']),
        odor: extractFirstKeywordMatch(source, ['味道重', '气味重', '正常']),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackMeasurementEvents(text) {
    const source = String(text || '');
    const weight = extractNullableDecimal(source, /(体重)[^\d]{0,6}(\d{1,2}(?:\.\d)?)/i);
    const height = extractNullableDecimal(source, /(身高)[^\d]{0,6}(\d{2,3}(?:\.\d)?)/i);
    const head = extractNullableDecimal(source, /(头围)[^\d]{0,6}(\d{2,3}(?:\.\d)?)/i);
    if (weight === null && height === null && head === null) {
      return [];
    }

    return [
      {
        date: '',
        time: '',
        weight_kg: weight,
        height_cm: height,
        head_circumference_cm: head,
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackMedicalVisitEvents(text) {
    const source = String(text || '');
    if (!/医院|门诊|就医|医生|儿科/.test(source)) {
      return [];
    }

    return [
      {
        date: '',
        time: '',
        hospital: extractFirstKeywordMatch(source, ['儿童医院', '妇幼', '医院']),
        department: extractFirstKeywordMatch(source, ['儿科', '皮肤科', '消化科', '急诊']),
        reason: extractFirstKeywordMatch(source, ['发烧', '红疹', '腹泻', '咳嗽', '复查']),
        doctor_advice: '',
        diagnosis_text: '',
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackAllergyFoodObservationEvents(text) {
    const source = String(text || '');
    if (!/第一次吃|新食物|新增辅食|过敏|脸红/.test(source)) {
      return [];
    }

    return [
      {
        date: '',
        time: '',
        food:
          extractFirstKeywordMatch(source, [
            '鸡蛋',
            '牛油果',
            '香蕉',
            '苹果',
            '南瓜',
            '米粉',
            '酸奶',
            '虾',
          ]) || '',
        is_new_food: /第一次吃|新食物|新增辅食/.test(source) ? true : null,
        reaction: extractFirstKeywordMatch(source, ['脸红', '红疹', '拉稀', '吐奶', '正常']),
        severity: extractFirstKeywordMatch(source, ['轻微', '明显', '严重']),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackCareEvents(text) {
    const source = String(text || '');
    const type = extractFirstKeywordMatch(source, [
      '洗澡',
      '户外',
      '晒太阳',
      '抚触',
      '按摩',
      '捏脊',
      '护肤',
      '护臀',
    ]);
    if (!type) {
      return [];
    }

    return [
      {
        time: '',
        type,
        product_name: '',
        brand: '',
        body_part: extractFirstKeywordMatch(source, ['脖子', '脸上', '屁股', '背上', '肚子']),
        duration_minutes: extractCountValue(source, /(洗澡|户外|晒太阳|抚触|按摩|捏脊)[^\d]{0,8}(\d+)\s*分钟/i),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackCryingEvents(text) {
    const source = String(text || '');
    if (!/哭闹|大哭|哭了|一直哭/.test(source)) {
      return [];
    }

    return [
      {
        time: '',
        duration_minutes: extractCountValue(source, /(哭闹|大哭|哭了|一直哭)[^\d]{0,8}(\d+)\s*分钟/i),
        severity: extractFirstKeywordMatch(source, ['轻微', '明显', '厉害']),
        suspected_reason_observed: extractFirstKeywordMatch(source, ['困了', '饿了', '肚子不舒服', '鼻塞', '打针后']),
        resolved_by: extractFirstKeywordMatch(source, ['抱着', '喂奶', '安抚', '哄睡', '拍嗝']),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackBedtimeRoutineEvents(text) {
    const source = String(text || '');
    if (!/睡前|哄睡|讲故事|睡觉前/.test(source)) {
      return [];
    }

    const steps = extractKeywordMatches(source, ['洗澡', '抚触', '喝奶', '讲故事', '哄睡']);
    return [
      {
        time: '',
        steps,
        duration_minutes: extractCountValue(source, /(睡前|哄睡|讲故事)[^\d]{0,8}(\d+)\s*分钟/i),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackBehaviorEvents(text) {
    const source = String(text || '');
    const behavior = extractFirstKeywordMatch(source, [
      '挠后背',
      '频繁眨眼',
      '揉眼睛',
      '抓耳朵',
      '摇头',
      '扭来扭去',
    ]);
    if (!behavior) {
      return [];
    }

    return [
      {
        time: '',
        behavior,
        count: extractCountValue(source, /(挠后背|频繁眨眼|揉眼睛|抓耳朵|摇头)[^\d]{0,8}(\d+)\s*次/i),
        duration_minutes: extractCountValue(source, /(挠后背|频繁眨眼|揉眼睛|抓耳朵|摇头)[^\d]{0,8}(\d+)\s*分钟/i),
        severity: extractFirstKeywordMatch(source, ['轻微', '明显', '频繁']),
        context: extractFirstKeywordMatch(source, ['睡前', '喝奶后', '夜里', '白天']),
        notes: buildTitleFromText(source),
      },
    ];
  }

  function buildFallbackMilestoneEvents(text) {
    const source = String(text || '');
    const skill = extractFirstKeywordMatch(source, [
      '翻身',
      '挥手',
      '爬',
      '独坐',
      '叫爸爸',
      '叫妈妈',
      '扶站',
    ]);
    if (!skill) {
      return [];
    }

    return [
      {
        date: '',
        type: extractFirstKeywordMatch(source, ['动作', '语言', '认知', '社交']) || '里程碑',
        skill,
        first_time: /第一次|终于会/.test(source) ? true : null,
        notes: buildTitleFromText(source),
      },
    ];
  }

  return {
    parseBabyRecordContent,
    parseBabyStandardInput,
  };
}

module.exports = {
  createBabyParser,
};
