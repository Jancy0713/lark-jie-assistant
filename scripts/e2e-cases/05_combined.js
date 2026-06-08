module.exports = [
  {
    name: '[Combined] 吃喝拉撒睡混合超长句子测压',
    category: 'parsing',
    input: '早上8点喝了180ml奶，10点拉了一次偏稀发绿，中午吃了30ml米粉，下午睡了2小时',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      replyContains: ['记', '成功'],
    }
  },
  {
    name: '[Combined] AI 分类器探测拦截能力测试',
    category: 'parsing',
    input: '发现他拉了一次，屁股还有红疹。刚才量了下发烧了38度，并且学会了翻身。',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'poop.count': 1,
        'vitals.events.0.temperature_c': 38
      }
    }
  }
];
