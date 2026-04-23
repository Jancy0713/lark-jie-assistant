/**
 * 宝宝记录端到端测试用例（完整版）
 *
 * 每个用例格式：
 *   name:     用例名称
 *   category: 分类 (routing / parsing / deterministic / resilience)
 *   input:    模拟的用户文本消息
 *   expect:   预期结果
 *     intent:           期望的 AI 路由意图 (record / get_report / analyze / chat / init)
 *     toolName:         期望的 tool_call.name (可选)
 *     noToolCall:       为 true 时表示不应产生 tool_call (chat 意图)
 *     replyContains:    回复文本应包含的关键词数组 (可选)
 *     replyNotContains: 回复文本不应包含的关键词数组 (可选)
 *     parsed:           对 parsed payload 的字段级断言 (可选)
 *       用路径表示，如 "feeding.milk_ml_total": 180
 *     parseStatus:      期望的 parse_status (可选)
 *     skipAI:           为 true 时表示该用例不需要 AI 调用 (确定性命令)
 *
 * 你可以在末尾的 "自定义用例区" 追加自己的测试用例。
 */

const TEST_CASES = [

  // ═══════════════════════════════════════════════════════════
  //  第一部分：AI 路由分类测试
  //  验证 AI Router 能否正确判断各种用户意图
  // ═══════════════════════════════════════════════════════════

  // ───── 1.1 record 意图 ─────

  {
    name: '路由-标准记录（喂奶+睡眠+排便）',
    category: 'routing',
    input: '今天7点喝奶180ml，10点拉了一次偏稀，下午睡了两觉，晚上醒了2次',
    expect: { 
      intent: 'record', 
      toolName: 'save_record',
      parsed: {
        'feeding.milk_ml_total': 180, // 奶量总计 (ml)
        'poop.count': 1,              // 排便次数
        'poop.status': 'abnormal',    // 排便状态（预估为异常：偏稀）
        'sleep.nap_count': 2,         // 白天小睡次数
        'sleep.night_wake_count': 2   // 夜醒次数
      }
    },
  },
  {
    name: '路由-口语极简记录',
    category: 'routing',
    input: '刚喝完奶 180',
    expect: { 
      intent: 'record',
      parsed: { 'feeding.milk_ml_total': 180 } // 奶量总计 (ml)
    },
  },
  {
    name: '路由-纯口语排便',
    category: 'routing',
    input: '拉了',
    expect: { 
      intent: 'record',
      parsed: { 'poop.count': 1 } // 排便次数
    },
  },
  {
    name: '路由-带emoji记录',
    category: 'routing',
    input: '💩拉了两次，第一次还行，第二次有点稀',
    expect: { 
      intent: 'record',
      parsed: {
        'poop.count': 2,           // 排便次数
        'poop.status': 'abnormal'  // 排便状态（包含偏稀）
      }
    },
  },
  {
    name: '路由-语音转文字风格（无标点长句）',
    category: 'routing',
    input: '今天早上六点多就醒了然后喝了一瓶奶大概有个一百八吧喝完就又睡了到九点多才起来',
    expect: { 
      intent: 'record',
      parsed: {
        'feeding.milk_ml_total': 180, // 奶量总计 (ml)
        'sleep.nap_count': 1          // 白天小睡次数
      }
    },
  },
  {
    name: '路由-辅食记录',
    category: 'routing',
    input: '中午第一次尝试了南瓜泥，吃了两小勺，好像还挺喜欢的',
    expect: { 
      intent: 'record',
      parsed: {
        'feeding.food_remarks': '南瓜泥',       // 饮食内容备注
        'milestone.first_time': '尝试南瓜泥'    // 首次发生（里程碑）记录
      }
    },
  },
  {
    name: '路由-母乳亲喂记录',
    category: 'routing',
    input: '上午亲喂了两次，每次大约15分钟',
    expect: { 
      intent: 'record',
      parsed: {
        'feeding.breast_feeding_count': 2,         // 亲喂次数
        'feeding.breast_feeding_duration_mins': 30 // 亲喂总时长（分钟）
      }
    },
  },

  // ───── 1.2 get_report 意图 ─────

  {
    name: '路由-查询今日日志',
    category: 'routing',
    input: '宝宝今天情况怎么样',
    expect: { intent: 'get_report', toolName: 'get_report' },
  },
  {
    name: '路由-本周报告',
    category: 'routing',
    input: '给我看看这周的报告',
    expect: { intent: 'get_report' },
  },
  {
    name: '路由-口语问今天',
    category: 'routing',
    input: '今天记了啥',
    expect: { intent: 'get_report' },
  },
  {
    name: '路由-月度汇总',
    category: 'routing',
    input: '帮我看看这个月的汇总',
    expect: { intent: 'get_report' },
  },

  // ───── 1.3 analyze 意图 ─────

  {
    name: '路由-分析类问题',
    category: 'routing',
    input: '最近一周夜醒是不是变多了？',
    expect: { intent: 'analyze' },
  },
  {
    name: '路由-趋势对比',
    category: 'routing',
    input: '这周和上周的奶量对比怎么样',
    expect: { intent: 'analyze' },
  },
  {
    name: '路由-规律分析',
    category: 'routing',
    input: '宝宝排便有什么规律吗',
    expect: { intent: 'analyze' },
  },

  // ───── 1.4 chat 意图（不应入库）─────

  {
    name: '路由-闲聊打招呼',
    category: 'routing',
    input: '你好呀',
    expect: { intent: 'chat', noToolCall: true },
  },
  {
    name: '路由-闲聊问天气',
    category: 'routing',
    input: '今天天气怎么样',
    expect: { intent: 'chat', noToolCall: true },
  },
  {
    name: '路由-闲聊谢谢',
    category: 'routing',
    input: '好的谢谢',
    expect: { intent: 'chat', noToolCall: true },
  },

  // ───── 1.5 init 意图 ─────

  {
    name: '路由-初始化档案',
    category: 'routing',
    input: '宝宝初始化: 姓名: 米粒；出生日期: 2025-11-01；性别: 女',
    expect: { intent: 'init', toolName: 'upsert_profile' },
  },
  {
    name: '路由-查看档案',
    category: 'routing',
    input: '看看宝宝档案',
    expect: { intent: 'init' },
  },

  // ═══════════════════════════════════════════════════════════
  //  第二部分：记录解析 + 入库测试
  //  验证 Router → Parser → 入库 → 聚合 的完整链路
  // ═══════════════════════════════════════════════════════════

  // ───── 2.1 喂奶场景 ─────

  {
    name: '解析-单次奶量',
    category: 'parsing',
    input: '上午喝了200ml奶',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'feeding.milk_ml_total': 200 }, // 奶量总计 (ml)
    },
  },
  {
    name: '解析-多次奶量累计',
    category: 'parsing',
    input: '早上喝了180ml，中午喝了160ml，下午喝了150ml',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'feeding.milk_ml_total': 490 }, // 这三次叠加的奶量总计 (ml)
    },
  },
  {
    name: '解析-母乳+奶粉混喂',
    category: 'parsing',
    input: '上午亲喂了一次大概20分钟，下午瓶喂120ml配方奶',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.breast_feeding_count': 1,         // 亲喂次数
        'feeding.breast_feeding_duration_mins': 20,// 亲喂总时长 (分钟)
        'feeding.milk_ml_total': 120               // 瓶喂/配方奶补充量 (ml)
      },
    },
  },
  {
    name: '解析-奶量不带ml单位',
    category: 'parsing',
    input: '喝了一瓶奶 180',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'feeding.milk_ml_total': 180 }, // 奶量总计 (ml)
    },
  },
  {
    name: '解析-夜奶',
    category: 'parsing',
    input: '昨晚夜奶2次，凌晨1点和4点各喝了100ml',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'feeding.night_feeding_count': 2, // 夜奶次数
        'feeding.milk_ml_total': 200      // 奶量总计 (ml)
      },
    },
  },

  // ───── 2.2 辅食场景 ─────

  {
    name: '解析-辅食单品',
    category: 'parsing',
    input: '中午吃了米粉，大概30ml泡的',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'feeding.food_remarks': '米粉',  // 辅食内容备注
        'feeding.food_ml_total': 30      // 辅食/米糊容量测算 (ml)
      },
    },
  },
  {
    name: '解析-辅食多品类',
    category: 'parsing',
    input: '今天吃了米粉、南瓜泥、半个蛋黄，都是上午吃的',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.food_remarks': '米粉、南瓜泥、半个蛋黄' // 混合辅食内容备注
      },
    },
  },
  {
    name: '解析-喝水量',
    category: 'parsing',
    input: '下午喝水50ml，晚上又喝了30ml',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'feeding.water_ml_total': 80 }, // 喝水量总计 (ml)
    },
  },

  // ───── 2.3 睡眠场景 ─────

  {
    name: '解析-午睡简单记录',
    category: 'parsing',
    input: '上午睡了一觉，从10点到11点半',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'sleep.nap_count': 1,           // 白天小睡次数
        'sleep.nap_duration_mins': 90   // 白天小睡总时长 (分钟)
      },
    },
  },
  {
    name: '解析-夜醒多次',
    category: 'parsing',
    input: '昨晚醒了4次，夜奶2次，凌晨3点醒了哄了半小时才睡',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sleep.night_wake_count': 4,       // 夜醒次数
        'feeding.night_feeding_count': 2,  // 夜奶次数
      },
    },
  },
  {
    name: '解析-睡眠质量差',
    category: 'parsing',
    input: '昨晚睡得不好，翻来覆去总醒，大概醒了5、6次',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sleep.night_wake_count': 5,          // 提取夜醒次数
        'sleep.night_sleep_quality': 'poor'   // 评估睡眠质量为差
      },
    },
  },
  {
    name: '解析-白天两觉',
    category: 'parsing',
    input: '上午10点到11点睡了一觉，下午2点到3点半又睡了一觉',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'sleep.nap_count': 2,             // 白天小睡次数
        'sleep.nap_duration_mins': 180    // 小睡合计总时长 (分钟)
      },
    },
  },

  // ───── 2.4 排便场景 ─────

  {
    name: '解析-口语化排便',
    category: 'parsing',
    input: '刚拉了一次 偏稀 有点绿',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'poop.count': 1,              // 排便次数
        'poop.status': 'abnormal'     // 排便状态（识别为异常状态描述）
      },
    },
  },
  {
    name: '解析-多次排便带描述',
    category: 'parsing',
    input: '今天拉了3次，上午两次偏稀，下午一次成型的',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'poop.count': 3,              // 累计排便次数
        'poop.status': 'abnormal'     // 排便状态（整体判定，包含非正常描述即异常）
      },
    },
  },
  {
    name: '解析-便秘描述',
    category: 'parsing',
    input: '已经两天没拉了，今天终于拉了一次，比较干硬',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'poop.count': 1,                  // 今日排便次数
        'poop.status': 'constipation'     // 识别到干硬、多日未拉便秘迹象 (状态：便秘)
      },
    },
  },

  // ───── 2.5 体温/生命体征 ─────

  {
    name: '解析-体温正常',
    category: 'parsing',
    input: '下午量了体温36.5度，正常',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'vitals.temperature_c': 36.5 }, // 体温读数 (摄氏度)
    },
  },
  {
    name: '解析-发烧记录',
    category: 'parsing',
    input: '下午体温38.2度，精神还好，没有给退烧药',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'vitals.temperature_c': 38.2, // 体温读数 (摄氏度)
        'vitals.fever': true          // 判定发烧标志位打开
      },
    },
  },
  {
    name: '解析-含体温和吐奶',
    category: 'parsing',
    input: '下午体温37.8度，喝完奶20分钟后吐了一点',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'vitals.temperature_c': 37.8, // 体温读数 (摄氏度)
        'feeding.spit_up': true       // 吐奶记录标志位打开
      },
    },
  },

  // ───── 2.6 疫苗/就医 ─────

  {
    name: '解析-疫苗记录',
    category: 'parsing',
    input: '今天上午去打了十三价肺炎第二针，打在左腿上，打完哭了一小会儿，回来后精神还可以',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'vitals.vaccine': '十三价肺炎第二针', // 疫苗品类与针次纪要
        'care.crying': true                    // 哭闹标记
      },
    },
  },
  {
    name: '解析-就医记录',
    category: 'parsing',
    input: '今天去儿童医院儿科看了一下，医生说有点轻微湿疹，开了药膏',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'vitals.hospital_visit': true, // 就诊记录标志位
        'rash.present': true,          // 皮疹/湿疹存在标记
        'sick.medication': '药膏'      // 药品使用/开药记录
      },
    },
  },
  {
    name: '解析-发烧就医',
    category: 'parsing',
    input: '宝宝昨晚开始发烧38.5，今天早上去医院查了血常规，医生说是病毒感染，开了退热贴和美林',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'vitals.temperature_c': 38.5,    // 记录发烧峰值
        'vitals.hospital_visit': true,   // 就诊标志位
        'sick.symptom': '病毒感染',      // 病因/症状纪要
        'sick.medication': '退热贴，美林'// 用药记录纪要
      },
    },
  },

  // ───── 2.7 皮肤/疹子 ─────

  {
    name: '解析-红疹记录',
    category: 'parsing',
    input: '脖子上有点小红疹，可能是热的',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 'rash.present': true }, // 皮疹现象存在
    },
  },
  {
    name: '解析-湿疹护理',
    category: 'parsing',
    input: '脸上湿疹又起来了，涂了两次药膏，下午稍微好一点',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'rash.present': true,     // 皮疹/湿疹发生存在
        'sick.medication': '药膏' // 外敷用药记录
      },
    },
  },

  // ───── 2.8 新食物观察 ─────

  {
    name: '解析-新食物过敏观察',
    category: 'parsing',
    input: '今天第一次吃鸡蛋，吃了半个蛋黄，观察了两小时没有过敏反应',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.food_remarks': '鸡蛋，半个蛋黄', // 食物日志
        'milestone.first_time': '吃鸡蛋',         // 首次接触食物/事件纪要
        'rash.present': false                     // 未过敏则显性记录暂无皮疹发生
      },
    },
  },
  {
    name: '解析-新食物有反应',
    category: 'parsing',
    input: '今天试了虾仁泥，吃了一小口，过了一个小时脸上出了几个小红点，不确定是不是过敏',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.food_remarks': '虾仁泥', // 食物纪要
        'rash.present': true              // 有过敏疑似反应(皮疹/发红)标记
      },
    },
  },

  // ───── 2.9 日常护理 ─────

  {
    name: '解析-洗澡记录',
    category: 'parsing',
    input: '晚上7点洗了澡，水温38度，洗了大概10分钟',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'care.bath': true,            // 护理项: 洗澡标记
        'vitals.temperature_c': 38    // 有时水温与体温混用、亦可存单独的洗澡水温字段，此处沿用
      },
    },
  },
  {
    name: '解析-户外活动',
    category: 'parsing',
    input: '下午出去晒了半小时太阳，在小区里推车溜了一圈',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'care.outdoor_activity': true // 护理项: 户外活动标志
      },
    },
  },

  // ───── 2.10 情绪/活动/里程碑 ─────

  {
    name: '解析-好情绪+活动',
    category: 'parsing',
    input: '今天精神特别好，上午在客厅爬了好久，翻身也很溜了',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'milestone.activity': '客厅爬，翻身' // 大动作等活动里程描述
      },
    },
  },
  {
    name: '解析-里程碑第一次翻身',
    category: 'parsing',
    input: '今天第一次自己翻了身！从仰卧翻到俯卧，翻完自己还愣了一下哈哈',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'milestone.first_time': '自己翻身' // 第一时刻/重大突破里程碑
      },
    },
  },
  {
    name: '解析-哭闹记录',
    category: 'parsing',
    input: '下午无缘无故大哭了半个小时，怎么哄都不行，后来喂了奶才好',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'care.crying': true,             // 出现哭闹不适标记
        'care.crying_duration_mins': 30  // 哭闹总时长估算 (分钟)
      },
    },
  },

  // ───── 2.11 症状/用药 ─────

  {
    name: '解析-感冒症状',
    category: 'parsing',
    input: '今天开始流鼻涕了，清鼻涕，偶尔咳两声，精神还行',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sick.symptom': '流鼻涕，咳嗽' // 病理症状描述提取
      },
    },
  },
  {
    name: '解析-用药记录',
    category: 'parsing',
    input: '上午吃了益生菌，下午给吃了半包蒙脱石散',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'sick.medication': '益生菌，蒙脱石散' // 药物摄入日志
      },
    },
  },

  // ───── 2.12 混合复杂场景 ─────

  {
    name: '解析-喂奶+睡眠+排便混合记录',
    category: 'parsing',
    input: '今天7点喝奶180ml，10点拉了一次偏稀，下午睡了两觉，晚上醒了2次',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.milk_ml_total': 180, // 奶量总计 (ml)
        'poop.count': 1,              // 排便次数
        'poop.status': 'abnormal',    // 排便判定状态: 异常
        'sleep.nap_count': 2,         // 白天小睡次数
        'sleep.night_wake_count': 2   // 夜醒次数
      },
      replyContains: ['已记'],
    },
  },
  {
    name: '解析-一整天完整记录',
    category: 'parsing',
    input:
      '早上6点半醒了，先喝了180ml奶，9点吃了点米粉，上午玩了一会儿就困了，10点到11点半睡了一觉。' +
      '中午12点又喝了160ml奶，下午2点到3点半又睡了一觉。' +
      '下午拉了2次便便，第一次偏稀发绿，第二次正常。' +
      '傍晚5点喝了150ml奶，精神还可以。' +
      '晚上8点洗澡，9点睡觉，夜里醒了3次。脖子上有点小红疹。',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.milk_ml_total': 490,     // 三次加和的总奶量 (ml)
        'feeding.food_remarks': '米粉',   // 辅食项目标记
        'poop.count': 2,                  // 全天排便总次数
        'poop.status': 'abnormal',        // 全天排便综合判断包含异常属性
        'sleep.nap_count': 2,             // 全天日间小睡次数
        'sleep.nap_duration_mins': 180,   // 白日小睡加和总时间
        'sleep.night_wake_count': 3,      // 夜间醒来次数
        'rash.present': true,             // 出疹子/发红印记点亮
        'care.bath': true                 // 洗澡记录点亮
      },
    },
  },
  {
    name: '解析-语音转文字风格（无标点）',
    category: 'parsing',
    input: '今天早上六点多就醒了然后喝了一瓶奶大概有个一百八吧喝完就又睡了到九点多才起来中午吃了点米粉不太爱吃下午又喝了一次奶一百六吧拉了一次便便还行不稀',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'feeding.milk_ml_total': 340,    // 分段提炼汇总总奶量 (ml)
        'feeding.food_remarks': '米粉',  // 辅食项目
        'sleep.nap_count': 1,            // 回笼觉或白天休息次数
        'poop.count': 1,                 // 排便总数
        'poop.status': 'normal'          // 排便状态（不稀/尚可）判断为正常
      },
    },
  },
  {
    name: '解析-带家人对话风格',
    category: 'parsing',
    input: '老公说宝宝上午喝了180ml奶，我回来的时候刚睡着，下午我喂了160ml，然后拉了一次，颜色正常',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.milk_ml_total': 340, // 第三人称和第一人称结合供提取的总奶量 (ml)
        'poop.count': 1,              // 排便频率
        'poop.status': 'normal'       // 色态正常排便
      },
    },
  },
  {
    name: '解析-带疑问的记录',
    category: 'parsing',
    input: '今天拉了3次都偏稀，是不是跟昨天换了奶粉有关系？另外喝了200ml奶',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'feeding.milk_ml_total': 200, // 不受问句干扰提起出的日常量
        'poop.count': 3,              // 排便笔录数
        'poop.status': 'abnormal'     // 疑难病灶症状提取
      },
    },
  },
  {
    name: '解析-极短输入一个字',
    category: 'parsing',
    input: '吐了',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.spit_up': true // 最短记录状态标志
      }
    },
  },
  {
    name: '解析-多条信息逗号分隔',
    category: 'parsing',
    input: '奶量200ml，便便1次正常，午睡1小时，精神好',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'feeding.milk_ml_total': 200,   // 短语直接提取总数
        'poop.count': 1,                // 便次数
        'poop.status': 'normal',        // 便状态
        'sleep.nap_duration_mins': 60   // 大致小睡时长转换即 60mins
      },
    },
  },
  {
    name: '解析-超长详细记录',
    category: 'parsing',
    input:
      '6:00 醒来，换了尿布，很湿。6:15 喂奶 180ml，喝得很快。' +
      '7:30 吃了米粉 30ml，不太爱吃，吃了一半。8:00 玩了一会儿积木。' +
      '9:00-10:30 上午觉，睡了一个半小时。10:30 醒来精神很好。' +
      '11:00 喂奶 160ml。拉了一次便便，偏稀发黄。' +
      '12:00-13:30 出去晒了会儿太阳。14:00-15:30 下午觉。' +
      '15:30 醒来喂水 50ml。16:00 喂奶 150ml。' +
      '17:30 吃了点南瓜泥和香蕉。18:30 洗澡。' +
      '19:00 喂奶 180ml。19:30 开始哄睡。20:00 入睡。' +
      '夜里 23:00 醒了一次，喂了 100ml 奶。凌晨 3:00 又醒了一次，拍了拍就睡了。',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: { 
        'feeding.milk_ml_total': 770,        // 汇总白夜里全部摄入奶量 (ml)
        'feeding.night_feeding_count': 1,    // 仅为夜间的喂奶发生频次
        'feeding.food_remarks': '米粉，南瓜泥，香蕉', // 提取出现的所有辅食品类
        'feeding.water_ml_total': 50,        // 针对性给水量总合 (ml)
        'poop.count': 1,                     // 单天解手次数
        'poop.status': 'abnormal',           // 判断“偏稀”纳入系统为非标状态
        'sleep.nap_count': 2,                // 午后上午小觉合计段数
        'sleep.nap_duration_mins': 180,      // 断续小睡合计总分钟时长
        'sleep.night_wake_count': 2,         // 安睡中被动打断叫醒次数
        'care.bath': true,                   // 今天是否有洗过澡
        'care.outdoor_activity': true        // 有走出室内过
      },
    },
  },

  // ═══════════════════════════════════════════════════════════
  //  第三部分：确定性命令测试
  // ═══════════════════════════════════════════════════════════

  {
    name: '确定性-使用说明',
    category: 'deterministic',
    input: '使用说明',
    expect: {
      skipAI: true,
      replyContains: ['宝宝记录助手', '使用'],
    },
  },
  {
    name: '确定性-系统状态',
    category: 'deterministic',
    input: '系统状态',
    expect: {
      skipAI: true,
      replyContains: ['系统状态'],
    },
  },

  // ═══════════════════════════════════════════════════════════
  //  第四部分：容灾测试
  // ═══════════════════════════════════════════════════════════

  {
    name: '容灾-AI不可用时pending入库',
    category: 'resilience',
    input: '今天喝了200ml奶，拉了一次',
    expect: {
      replyContains: ['暂存', 'Pending'],
      parseStatus: 'pending',
    },
  },

  // ═══════════════════════════════════════════════════════════
  //  第五部分：自定义用例区
  //  在这里追加你的测试用例
  // ═══════════════════════════════════════════════════════════

  {
    name: '自定义-完整入库数据格式审核',
    category: 'parsing',
    input: '早上8点喝了180ml奶，10点拉了一次偏稀发绿，中午吃了30ml米粉，下午睡了2小时',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        // 哺乳相关
        'feeding.milk_ml_total': 180,   // 今日奶量总计 (ml)
        'feeding.food_ml_total': 30,    // 辅食容量测算 (ml)
        // 排便相关
        'poop.count': 1,                // 排便次数
        'poop.status': 'abnormal',      // 状态异常判断根据（偏稀发绿）
        // 睡眠相关
        'sleep.nap_count': 1,           // 白天小睡次数
        'sleep.nap_duration_mins': 120  // 白天小睡总时长 (分钟)
      },
      replyContains: ['已记'],
    },
  },

  // ═══════════════════════════════════════════════════════════
  //  第六部分：期末报告测试
  //  由于执行到这里时，前面所有用例的数据都已经入库，
  //  此时可以测试一次生成当天的总汇报，校验提取与整合效果
  // ═══════════════════════════════════════════════════════════

  {
    name: '报告-今日大汇总验证',
    category: 'deterministic', // 或 parsing 测试其报告能力
    input: '帮我总结一下今天所有的情况',
    expect: {
      intent: 'get_report',
      toolName: 'get_report',
      // 这里可以写几个前面用例必含的核心关键词，看大模型是否成功聚合了这些离散记录
      // 根据此前执行通过的 parsed 数据累计：
      // - feeding.milk_ml_total 预期总共录入了: 4430 (ml)
      // - poop.count 预期总共录入了: 20 (次)
      // 只要底层计算和最终模型输出时没有胡说八道，则下面这些固定的累加数字必定会被返回！
      replyContains: ['4430', '20'],
    },
  },
];

module.exports = { TEST_CASES };
