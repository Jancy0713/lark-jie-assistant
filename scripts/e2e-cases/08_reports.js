module.exports = [
  {
    name: '[Report] 获取今日日志 (Daily Log)',
    category: 'deterministic',
    input: '帮我拉一下今天的日志明细',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
      arguments: (args) => args.report_type === 'daily_log',
      replyContains: ['今日日志', '摘要', '喂养', '睡眠']
    }
  },
  {
    name: '[Report] 生成今日日报 (Daily Report)',
    category: 'deterministic',
    input: '帮我生成一份今天的日报',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
      arguments: (args) => args.report_type === 'daily_report',
      replyContains: ['今日日报', '记录天数', '总排便次数']
    }
  },
  {
    name: '[Report] 查看本周周报 (Weekly Analysis)',
    category: 'deterministic',
    input: '这周宝宝的情况怎么样？做个总结',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
      arguments: (args) => args.report_type === 'weekly_report' || args.report_type === 'range_report',
      replyContains: ['报告', '上周']
    }
  },
  {
    name: '[Report] 查看本月报告 (Monthly Report)',
    category: 'deterministic',
    input: '我想看这个月的总结报告',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
      arguments: (args) => args.report_type === 'monthly_report',
      replyContains: ['本月报告', '2026']
    }
  }
];
