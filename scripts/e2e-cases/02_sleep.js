module.exports = [
  {
    name: '[Sleep] 白天小睡（时长计算）',
    category: 'parsing',
    input: '下午睡了两个小时',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sleep.nap_count': 1,
        'sleep.sessions.0.type': 'nap',
      }
    }
  },
  {
    name: '[Sleep] 夜间频繁夜醒',
    category: 'parsing',
    input: '昨晚夜醒了3次，睡眠质量很差',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sleep.night_wake_count': 3,
      }
    }
  }
];
