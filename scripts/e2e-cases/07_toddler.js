module.exports = [
  {
    name: '[Toddler] 复杂大龄辅食与成人化排便',
    category: 'parsing',
    input: '今晚宝宝食用面条拌牛肝菌、黄瓜和瘦肉末，还吃了两块大肥肉。晚间排便成条状，量中等。',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.sessions.0.type': 'food',
        'poop.count': 1,
      }
    }
  },
  {
    name: '[Toddler] 睡前对抗与新技能里程碑',
    category: 'parsing',
    input: '今天晚上宝宝刷牙有点抗拒，有点哭闹，但是今天已经会自己漱口+吐水了 只是不会每次都吐，偶尔会喝下去。今天晚上 9点35入睡',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'care_events.0.type': '刷牙',
        'milestone_events.0.skill': '吐水', 
        'sleep.sessions.0.type': 'night_sleep',
        'sleep.sessions.0.start_time': '21:35',
      }
    }
  },
  {
    name: '[Toddler] 起床与极其频繁的夜醒夜奶',
    category: 'parsing',
    input: '宝宝今天早上起床时间 8点15 昨晚 22:30 23:30 2点左右 5点左右 醒了 2,5点五点都喂了奶',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sleep.wake_actions.0.time': '08:15', // 起床时间
        'sleep.night_wake_count': 4, // 22:30, 23:30, 2点, 5点
        'feeding.night_feeding_count': 2, // 2点和5点喂了奶
      }
    }
  }
];
