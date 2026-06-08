module.exports = [
  {
    name: '[Vitals] 体征发烧与用药',
    category: 'parsing',
    input: '晚上发烧38.5度，喂了2ml美林退烧药',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'vitals.events.0.temperature_c': 38.5,
        'medication_events.0.name': '美林',
      }
    }
  },
  {
    name: '[Care] 日常护理与里程碑',
    category: 'parsing',
    input: '下午洗了个澡，并且他今天第一次学会了自己翻身',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'milestone_events.0.first_time': true,
        'milestone_events.0.skill': '翻身',
      }
    }
  }
];
