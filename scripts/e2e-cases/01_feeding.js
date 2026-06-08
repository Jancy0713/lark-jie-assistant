module.exports = [
  {
    name: '[Feeding] 基础配方奶（单点验证）',
    category: 'parsing',
    input: '早上11:30喝了180ml奶',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.sessions.0.time': '11:30',
        'feeding.sessions.0.type': 'milk_bottle',
        'feeding.sessions.0.amount_ml': 180,
      }
    }
  },
  {
    name: '[Feeding] 母乳亲喂（时长与次数统计）',
    category: 'parsing',
    input: '中午亲喂了20分钟',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.breast_feeding_count': 1,
        'feeding.breast_feeding_duration_mins': 20,
        'feeding.sessions.0.type': 'breast_milk',
      }
    }
  },
  {
    name: '[Feeding] 添加辅食与喝水',
    category: 'parsing',
    input: '下午2点吃了30g米粉，还喝了50ml水',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.water_ml_total': 50,
        'feeding.sessions.0.type': 'food', // 辅食 session
      }
    }
  }
];
