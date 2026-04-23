function createBabyQueryService(deps) {
  const { listBabyDailyRecords, mergeUniqueStrings } = deps;

  const metricRegistry = createMetricRegistry();
  const metricAliasMap = createMetricAliasMap();
  const metricCatalog = createMetricCatalog();

  function queryBabyMetrics({ chatId, startDate, endDate, metrics }) {
    const records = listRecords({ chatId, startDate, endDate });
    const normalizedMetrics = normalizeMetricKeys(metrics);
    const result = {
      start_date: startDate,
      end_date: endDate,
      days: records.length,
      metrics: {},
    };

    for (const metric of normalizedMetrics) {
      result.metrics[metric] = computeMetric(metric, records);
    }

    return result;
  }

  function compareBabyMetrics({
    chatId,
    currentStartDate,
    currentEndDate,
    previousStartDate,
    previousEndDate,
    metrics,
  }) {
    const current = queryBabyMetrics({
      chatId,
      startDate: currentStartDate,
      endDate: currentEndDate,
      metrics,
    });
    const previous = queryBabyMetrics({
      chatId,
      startDate: previousStartDate,
      endDate: previousEndDate,
      metrics,
    });

    return {
      current,
      previous,
      delta: buildMetricDelta(current.metrics, previous.metrics),
    };
  }

  function listRecords({ chatId, startDate, endDate }) {
    return listBabyDailyRecords({
      chatId,
      dateFrom: startDate,
      dateTo: endDate,
    }).sort((a, b) => String(a.date_key).localeCompare(String(b.date_key)));
  }

  function computeMetric(metric, records) {
    const handler = metricRegistry[metric];
    return typeof handler === 'function' ? handler(records) : null;
  }

  function normalizeMetricKeys(metrics) {
    const source = Array.isArray(metrics) ? metrics : [];
    const normalized = [];

    for (const metric of source) {
      const normalizedMetric = normalizeMetricKey(metric);
      if (!normalizedMetric || normalized.includes(normalizedMetric)) {
        continue;
      }

      normalized.push(normalizedMetric);
    }

    return normalized;
  }

  function normalizeMetricKey(metric) {
    const key = String(metric || '').trim().toLowerCase();
    return metricAliasMap[key] || '';
  }

  function createMetricRegistry() {
    return {
      ...createBaseMetricHandlers(),
      ...createFeedingMetricHandlers(),
      ...createSleepMetricHandlers(),
      ...createPoopMetricHandlers(),
      ...createRashMetricHandlers(),
      ...createGeneralMetricHandlers(),
      ...createHealthMetricHandlers(),
      ...createCareMetricHandlers(),
      ...createDevelopmentMetricHandlers(),
      ...createBreakdownMetricHandlers(),
    };
  }

  function createBaseMetricHandlers() {
    return {
      recorded_days: (records) => records.length,
      summaries: (records) =>
        records.map((record) => ({
          date_key: record.date_key,
          summary: String(record.summary || '').trim(),
        })),
    };
  }

  function createFeedingMetricHandlers() {
    return {
      milk_total: (records) => sumRecordField(records, (record) => record.feeding?.milk_ml_total),
      milk_avg: (records) =>
        averageRecordField(records, (record) => record.feeding?.milk_ml_total),
      water_total: (records) =>
        sumRecordField(records, (record) => record.feeding?.water_ml_total),
      water_avg: (records) =>
        averageRecordField(records, (record) => record.feeding?.water_ml_total),
      night_feed_total: (records) =>
        sumRecordField(records, (record) => record.feeding?.night_feeding_count),
      night_feed_avg: (records) =>
        averageRecordField(records, (record) => record.feeding?.night_feeding_count),
      food_list: (records) => collectUniqueStrings(records, (record) => record.feeding?.foods),
      feeding_note_list: (records) =>
        collectUniqueStrings(records, (record) => record.feeding?.notes),
      feeding_session_count: (records) =>
        sumRecordField(records, (record) => (record.feeding?.sessions || []).length),
      milk_recorded_days: (records) =>
        records.filter((record) => Number(record.feeding?.milk_ml_total || 0) > 0).length,
      low_milk_days: (records) =>
        records
          .filter((record) => {
            const milk = Number(record.feeding?.milk_ml_total || 0);
            return milk > 0 && milk < 180;
          })
          .map((record) => ({
            date_key: record.date_key,
            milk_ml_total: Number(record.feeding?.milk_ml_total || 0),
            night_wake_count: Number(record.sleep?.night_wake_count || 0),
          })),
    };
  }

  function createSleepMetricHandlers() {
    return {
      night_wake_total: (records) =>
        sumRecordField(records, (record) => record.sleep?.night_wake_count),
      night_wake_avg: (records) =>
        averageRecordField(records, (record) => record.sleep?.night_wake_count),
      nap_total: (records) => sumRecordField(records, (record) => record.sleep?.nap_count),
      nap_avg: (records) => averageRecordField(records, (record) => record.sleep?.nap_count),
      sleep_session_count: (records) =>
        sumRecordField(records, (record) => (record.sleep?.sessions || []).length),
      wake_action_count: (records) =>
        sumRecordField(records, (record) => (record.sleep?.wake_actions || []).length),
      sleep_quality_tags: (records) =>
        collectUniqueStrings(records, (record) =>
          record.sleep?.sleep_quality ? [record.sleep.sleep_quality] : []
        ),
      sleep_note_list: (records) =>
        collectUniqueStrings(records, (record) => record.sleep?.notes),
      high_night_wake_days: (records) =>
        records
          .filter((record) => Number(record.sleep?.night_wake_count || 0) >= 2)
          .map((record) => ({
            date_key: record.date_key,
            night_wake_count: Number(record.sleep?.night_wake_count || 0),
            milk_ml_total: Number(record.feeding?.milk_ml_total || 0),
          })),
    };
  }

  function createPoopMetricHandlers() {
    return {
      poop_total: (records) => sumRecordField(records, (record) => record.poop?.count),
      poop_avg: (records) => averageRecordField(records, (record) => record.poop?.count),
      poop_abnormal_days: (records) =>
        records
          .filter((record) => record.poop?.abnormal)
          .map((record) => ({
            date_key: record.date_key,
            descriptions: record.poop?.descriptions || [],
            foods: record.feeding?.foods || [],
          })),
      poop_description_list: (records) =>
        collectUniqueStrings(records, (record) => record.poop?.descriptions),
      poop_event_count: (records) =>
        sumRecordField(records, (record) => (record.poop?.events || []).length),
      poop_abnormal_count: (records) =>
        records.filter((record) => record.poop?.abnormal).length,
    };
  }

  function createRashMetricHandlers() {
    return {
      rash_days: (records) => records.filter((record) => record.rash?.present).length,
      rash_location_list: (records) =>
        collectUniqueStrings(records, (record) => record.rash?.locations),
      rash_description_list: (records) =>
        collectUniqueStrings(records, (record) => record.rash?.descriptions),
      rash_event_count: (records) =>
        sumRecordField(records, (record) => (record.rash?.events || []).length),
      rash_days_detail: (records) =>
        records
          .filter((record) => record.rash?.present || (record.rash?.locations || []).length > 0)
          .map((record) => ({
            date_key: record.date_key,
            locations: record.rash?.locations || [],
            descriptions: record.rash?.descriptions || [],
            foods: record.feeding?.foods || [],
          })),
    };
  }

  function createGeneralMetricHandlers() {
    return {
      mood_tag_list: (records) => collectUniqueStrings(records, (record) => record.mood?.tags),
      activity_list: (records) => collectUniqueStrings(records, (record) => record.activity),
      medication_list: (records) => collectUniqueStrings(records, (record) => record.medication),
      medication_event_count: (records) =>
        sumRecordField(records, (record) => (record.medication_events || []).length),
      abnormal_days: (records) =>
        records.filter(
          (record) => record.poop?.abnormal || (record.abnormal_signs || []).length > 0
        ).length,
      abnormal_sign_list: (records) =>
        collectUniqueStrings(records, (record) => record.abnormal_signs),
      question_list: (records) => collectUniqueStrings(records, (record) => record.questions),
      symptom_list: (records) => collectUniqueStrings(records, (record) => record.symptoms),
      symptom_event_count: (records) =>
        sumRecordField(records, (record) => (record.symptom_events || []).length),
      spit_up_event_count: (records) =>
        sumRecordField(records, (record) => (record.spit_up_events || []).length),
      tag_list: (records) => collectUniqueStrings(records, (record) => record.tags),
    };
  }

  function createHealthMetricHandlers() {
    return {
      temperature_event_count: (records) =>
        sumRecordField(records, (record) => (record.vitals?.events || []).length),
      latest_temperature_c: (records) => extractLatestNumber(records, (record) => record.vitals?.temperature_c),
      latest_weight_kg: (records) => extractLatestNumber(records, (record) => record.vitals?.weight_kg),
      vaccination_count: (records) =>
        sumRecordField(records, (record) => (record.vaccinations || []).length),
      urine_event_count: (records) =>
        sumRecordField(records, (record) => (record.urine_events || []).length),
      urine_days: (records) =>
        records.filter((record) => (record.urine_events || []).length > 0).length,
      urine_color_list: (records) =>
        collectUniqueStringsFromObjects(records, 'urine_events', 'color'),
      urine_amount_list: (records) =>
        collectUniqueStringsFromObjects(records, 'urine_events', 'amount'),
      measurement_event_count: (records) =>
        sumRecordField(records, (record) => (record.measurement_events || []).length),
      latest_measurement: (records) => extractLatestMeasurement(records),
      medical_visit_event_count: (records) =>
        sumRecordField(records, (record) => (record.medical_visit_events || []).length),
      medical_visit_reason_list: (records) =>
        collectUniqueStringsFromObjects(records, 'medical_visit_events', 'reason'),
      allergy_food_observation_count: (records) =>
        sumRecordField(records, (record) => (record.allergy_food_observation_events || []).length),
      allergy_food_list: (records) =>
        collectUniqueStringsFromObjects(records, 'allergy_food_observation_events', 'food'),
      allergy_reaction_list: (records) =>
        collectUniqueStringsFromObjects(records, 'allergy_food_observation_events', 'reaction'),
    };
  }

  function createCareMetricHandlers() {
    return {
      care_event_count: (records) =>
        sumRecordField(records, (record) => (record.care_events || []).length),
      care_type_list: (records) =>
        collectUniqueStringsFromObjects(records, 'care_events', 'type'),
      crying_event_count: (records) =>
        sumRecordField(records, (record) => (record.crying_events || []).length),
      crying_duration_total: (records) =>
        sumNestedNumberField(records, 'crying_events', 'duration_minutes'),
      crying_reason_list: (records) =>
        collectUniqueStringsFromObjects(records, 'crying_events', 'suspected_reason_observed'),
      bedtime_routine_event_count: (records) =>
        sumRecordField(records, (record) => (record.bedtime_routine_events || []).length),
      bedtime_step_list: (records) => collectBedtimeSteps(records),
      behavior_event_count: (records) =>
        sumRecordField(records, (record) => (record.behavior_events || []).length),
      behavior_list: (records) =>
        collectUniqueStringsFromObjects(records, 'behavior_events', 'behavior'),
    };
  }

  function createDevelopmentMetricHandlers() {
    return {
      milestone_event_count: (records) =>
        sumRecordField(records, (record) => (record.milestone_events || []).length),
      milestone_skill_list: (records) =>
        collectUniqueStringsFromObjects(records, 'milestone_events', 'skill'),
      milestone_first_time_count: (records) =>
        sumNestedBooleanCount(records, 'milestone_events', 'first_time'),
    };
  }

  function createBreakdownMetricHandlers() {
    return {
      daily_breakdown: (records) =>
        records.map((record) => ({
          date_key: record.date_key,
          milk_ml_total: Number(record.feeding?.milk_ml_total || 0),
          water_ml_total: Number(record.feeding?.water_ml_total || 0),
          poop_count: Number(record.poop?.count || 0),
          night_wake_count: Number(record.sleep?.night_wake_count || 0),
          night_feeding_count: Number(record.feeding?.night_feeding_count || 0),
          nap_count: Number(record.sleep?.nap_count || 0),
          rash_present: Boolean(record.rash?.present),
          crying_event_count: (record.crying_events || []).length,
          care_event_count: (record.care_events || []).length,
          urine_event_count: (record.urine_events || []).length,
          medical_visit_event_count: (record.medical_visit_events || []).length,
        })),
    };
  }

  function createMetricAliasMap() {
    return {
      recorded_days: 'recorded_days',
      days: 'recorded_days',
      summaries: 'summaries',
      summary_list: 'summaries',

      milk_total: 'milk_total',
      milk: 'milk_total',
      milk_avg: 'milk_avg',
      water_total: 'water_total',
      water: 'water_total',
      water_avg: 'water_avg',
      night_feed_total: 'night_feed_total',
      night_feed: 'night_feed_total',
      night_feed_avg: 'night_feed_avg',
      nap_total: 'nap_total',
      naps: 'nap_total',
      nap_avg: 'nap_avg',
      food_list: 'food_list',
      foods: 'food_list',
      feeding_note_list: 'feeding_note_list',
      feeding_session_count: 'feeding_session_count',
      milk_recorded_days: 'milk_recorded_days',
      low_milk_days: 'low_milk_days',

      night_wake_total: 'night_wake_total',
      night_wake: 'night_wake_total',
      night_wakes: 'night_wake_total',
      night_wake_avg: 'night_wake_avg',
      sleep_session_count: 'sleep_session_count',
      wake_action_count: 'wake_action_count',
      sleep_quality_tags: 'sleep_quality_tags',
      sleep_note_list: 'sleep_note_list',
      high_night_wake_days: 'high_night_wake_days',

      poop_total: 'poop_total',
      poop: 'poop_total',
      poop_avg: 'poop_avg',
      poop_abnormal_days: 'poop_abnormal_days',
      poop_description_list: 'poop_description_list',
      poop_event_count: 'poop_event_count',
      poop_abnormal_count: 'poop_abnormal_count',

      rash_days: 'rash_days',
      rash: 'rash_days',
      rash_location_list: 'rash_location_list',
      rash_description_list: 'rash_description_list',
      rash_event_count: 'rash_event_count',
      rash_days_detail: 'rash_days_detail',

      mood_tag_list: 'mood_tag_list',
      activity_list: 'activity_list',
      medication_list: 'medication_list',
      medication_event_count: 'medication_event_count',
      abnormal_days: 'abnormal_days',
      abnormal_sign_list: 'abnormal_sign_list',
      question_list: 'question_list',
      symptom_list: 'symptom_list',
      symptom_event_count: 'symptom_event_count',
      spit_up_event_count: 'spit_up_event_count',
      tag_list: 'tag_list',

      temperature_event_count: 'temperature_event_count',
      latest_temperature_c: 'latest_temperature_c',
      latest_weight_kg: 'latest_weight_kg',
      vaccination_count: 'vaccination_count',
      urine_event_count: 'urine_event_count',
      urine_days: 'urine_days',
      urine_color_list: 'urine_color_list',
      urine_amount_list: 'urine_amount_list',
      measurement_event_count: 'measurement_event_count',
      latest_measurement: 'latest_measurement',
      medical_visit_event_count: 'medical_visit_event_count',
      medical_visit_reason_list: 'medical_visit_reason_list',
      allergy_food_observation_count: 'allergy_food_observation_count',
      allergy_food_list: 'allergy_food_list',
      allergy_reaction_list: 'allergy_reaction_list',

      care_event_count: 'care_event_count',
      care_type_list: 'care_type_list',
      crying_event_count: 'crying_event_count',
      crying_duration_total: 'crying_duration_total',
      crying_reason_list: 'crying_reason_list',
      bedtime_routine_event_count: 'bedtime_routine_event_count',
      bedtime_step_list: 'bedtime_step_list',
      behavior_event_count: 'behavior_event_count',
      behavior_list: 'behavior_list',

      milestone_event_count: 'milestone_event_count',
      milestone_skill_list: 'milestone_skill_list',
      milestone_first_time_count: 'milestone_first_time_count',

      daily_breakdown: 'daily_breakdown',
    };
  }

  function buildMetricDelta(currentMetrics, previousMetrics) {
    const delta = {};
    const keys = Array.from(
      new Set([
        ...Object.keys(currentMetrics || {}),
        ...Object.keys(previousMetrics || {}),
      ])
    );

    for (const key of keys) {
      const currentValue = currentMetrics?.[key];
      const previousValue = previousMetrics?.[key];

      if (typeof currentValue === 'number' && typeof previousValue === 'number') {
        delta[key] = Number((currentValue - previousValue).toFixed(1));
      }
    }

    return delta;
  }

  function collectUniqueStrings(records, selector) {
    const values = [];

    for (const record of records) {
      mergeUniqueStrings(values, selector(record) || []);
    }

    return values;
  }

  function collectUniqueStringsFromObjects(records, fieldName, keyName) {
    const values = [];

    for (const record of records) {
      for (const item of record[fieldName] || []) {
        const text = String(item?.[keyName] || '').trim();
        if (text && !values.includes(text)) {
          values.push(text);
        }
      }
    }

    return values;
  }

  function collectBedtimeSteps(records) {
    const steps = [];

    for (const record of records) {
      for (const item of record.bedtime_routine_events || []) {
        mergeUniqueStrings(steps, item?.steps || []);
      }
    }

    return steps;
  }

  function extractLatestNumber(records, selector) {
    for (let index = records.length - 1; index >= 0; index -= 1) {
      const value = Number(selector(records[index]));
      if (Number.isFinite(value) && value > 0) {
        return value;
      }
    }

    return null;
  }

  function extractLatestMeasurement(records) {
    for (let index = records.length - 1; index >= 0; index -= 1) {
      const events = records[index].measurement_events || [];
      for (let eventIndex = events.length - 1; eventIndex >= 0; eventIndex -= 1) {
        const event = events[eventIndex];
        if (
          event &&
          (event.weight_kg !== null ||
            event.height_cm !== null ||
            event.head_circumference_cm !== null)
        ) {
          return {
            date: String(event.date || records[index].date_key || '').trim(),
            time: String(event.time || '').trim(),
            weight_kg: toNullableNumber(event.weight_kg),
            height_cm: toNullableNumber(event.height_cm),
            head_circumference_cm: toNullableNumber(event.head_circumference_cm),
            notes: String(event.notes || '').trim(),
          };
        }
      }
    }

    return null;
  }

  function sumRecordField(records, selector) {
    let total = 0;

    for (const record of records) {
      total += Number(selector(record) || 0);
    }

    return total;
  }

  function averageRecordField(records, selector) {
    if (!records.length) {
      return 0;
    }

    return Number((sumRecordField(records, selector) / records.length).toFixed(1));
  }

  function sumNestedNumberField(records, fieldName, keyName) {
    let total = 0;

    for (const record of records) {
      for (const item of record[fieldName] || []) {
        total += Number(item?.[keyName] || 0);
      }
    }

    return total;
  }

  function sumNestedBooleanCount(records, fieldName, keyName) {
    let total = 0;

    for (const record of records) {
      for (const item of record[fieldName] || []) {
        if (item?.[keyName] === true) {
          total += 1;
        }
      }
    }

    return total;
  }

  function toNullableNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function getMetricsTool({ chatId, startDate, endDate, metrics }) {
    const result = queryBabyMetrics({
      chatId,
      startDate,
      endDate,
      metrics,
    });

    return {
      ok: true,
      ...result,
    };
  }

  return {
    queryBabyMetrics,
    compareBabyMetrics,
    getMetricsTool,
    getMetricCatalog: () => metricCatalog,
  };
}

function createMetricCatalog() {
  return {
    base: ['recorded_days', 'summaries'],
    feeding: [
      'milk_total',
      'milk_avg',
      'water_total',
      'water_avg',
      'night_feed_total',
      'night_feed_avg',
      'food_list',
      'feeding_note_list',
      'feeding_session_count',
      'milk_recorded_days',
      'low_milk_days',
    ],
    sleep: [
      'night_wake_total',
      'night_wake_avg',
      'nap_total',
      'nap_avg',
      'sleep_session_count',
      'wake_action_count',
      'sleep_quality_tags',
      'sleep_note_list',
      'high_night_wake_days',
    ],
    poop: [
      'poop_total',
      'poop_avg',
      'poop_abnormal_days',
      'poop_description_list',
      'poop_event_count',
      'poop_abnormal_count',
    ],
    rash: [
      'rash_days',
      'rash_location_list',
      'rash_description_list',
      'rash_event_count',
      'rash_days_detail',
    ],
    general: [
      'mood_tag_list',
      'activity_list',
      'medication_list',
      'medication_event_count',
      'abnormal_days',
      'abnormal_sign_list',
      'question_list',
      'symptom_list',
      'symptom_event_count',
      'spit_up_event_count',
      'tag_list',
    ],
    health: [
      'temperature_event_count',
      'latest_temperature_c',
      'latest_weight_kg',
      'vaccination_count',
      'urine_event_count',
      'urine_days',
      'urine_color_list',
      'urine_amount_list',
      'measurement_event_count',
      'latest_measurement',
      'medical_visit_event_count',
      'medical_visit_reason_list',
      'allergy_food_observation_count',
      'allergy_food_list',
      'allergy_reaction_list',
    ],
    care: [
      'care_event_count',
      'care_type_list',
      'crying_event_count',
      'crying_duration_total',
      'crying_reason_list',
      'bedtime_routine_event_count',
      'bedtime_step_list',
      'behavior_event_count',
      'behavior_list',
    ],
    development: [
      'milestone_event_count',
      'milestone_skill_list',
      'milestone_first_time_count',
    ],
    breakdown: ['daily_breakdown'],
  };
}

module.exports = {
  createBabyQueryService,
};
