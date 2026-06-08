module.exports = [
  {
    name: '[System] 普通寒暄与闲聊 (跳过存储)',
    category: 'deterministic', // 主要是路由测试
    input: '你好宝宝助手，早上好啊',
    expect: {
      intent: 'chat',
      noToolCall: true,
    }
  },
  {
    name: '[System] 生成数据期末总报表',
    category: 'deterministic',
    input: '帮我总结一下今天各个指标的状况',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
    }
  },
  {
    name: '[Resilience] 容灾入库：大模型不可用时',
    category: 'resilience',
    input: '今天11点喝了200ml奶，拉了一次',
    expect: {
      replyContains: ['暂存', 'Pending'],
      parseStatus: 'pending',
    }
  }
];
