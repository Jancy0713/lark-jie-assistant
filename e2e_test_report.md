# 宝宝记录助手 端到端测试报告

> 生成时间：2026/4/24 10:23:17
> 运行轮数：1
> ❌ 测试未全部通过

### [FAIL] [Feeding] 基础配方奶（单点验证）

- **输入**：`早上11:30喝了180ml奶`
- **错误**：parse_status 期望 completed，实际 fallback; feeding.sessions.0.time: 期望 "11:30", 实际 undefined; feeding.sessions.0.type: 期望 "milk_bottle", 实际 undefined; feeding.sessions.0.amount_ml: 期望 180, 实际 undefined
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "[时间:11:30] 早上11:30喝了180m",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: [时间:11:30] 早上11:30喝了180m

---
### [PASS] [Feeding] 母乳亲喂（时长与次数统计）

- **输入**：`中午亲喂了20分钟`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "中午亲喂20分钟",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": 1,
    "breast_feeding_duration_mins": 20,
    "notes": [],
    "sessions": [
      {
        "time": "12:00",
        "type": "breast_milk",
        "amount_ml": null,
        "item": "",
        "notes": "20分钟"
      }
    ]
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> 已保存宝宝记录。
摘要：中午亲喂20分钟
今日累计：奶量 0ml，夜醒 0次，排便 0次。

---
### [PASS] [Feeding] 添加辅食与喝水

- **输入**：`下午2点吃了30g米粉，还喝了50ml水`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "下午2点吃了30克米粉并喝了50毫升水",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": 50,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": [
      {
        "time": "14:00",
        "type": "food",
        "amount_ml": null,
        "item": "米粉",
        "notes": ""
      }
    ]
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 下午2点吃了30克米粉并喝了50毫升水

---
### [FAIL] [Sleep] 白天小睡（时长计算）

- **输入**：`下午睡了两个小时`
- **错误**：sleep.nap_count: 期望 1, 实际 null; sleep.sessions.0.type: 期望 "nap", 实际 undefined
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "下午休息了两小时睡眠时间。",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 下午休息了两小时睡眠时间。

---
### [PASS] [Sleep] 夜间频繁夜醒

- **输入**：`昨晚夜醒了3次，睡眠质量很差`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "昨晚夜醒3次睡眠质量很差",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": 3,
    "sleep_quality": "很差",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 昨晚夜醒3次睡眠质量很差

---
### [PASS] [Poop] 正常排便

- **输入**：`早上10点拉了一次大便，成型发黄`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "早上10点拉了一次成型发黄的大便",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": 1,
    "descriptions": [
      "成型发黄"
    ],
    "abnormal": null,
    "events": [
      {
        "time": "10:00",
        "texture": "成型",
        "color": "发黄",
        "abnormal": null,
        "notes": ""
      }
    ]
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 早上10点拉了一次成型发黄的大便

---
### [PASS] [Rash] 皮肤起疹异常

- **输入**：`中午发现他屁股上起了两颗小红疹，有点明显的红`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "中午发现他屁股上起了两颗小红疹，有明显红肿。",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [
      "屁股"
    ],
    "descriptions": [
      "起了两颗小红疹，有点明显的红"
    ],
    "events": [
      {
        "time": "中午",
        "location": "屁股",
        "severity": "",
        "description": "起了两颗小红疹，有点明显的红"
      }
    ]
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> 已保存宝宝记录。
摘要：中午发现他屁股上起了两颗小红疹，有明显红肿。
今日累计：奶量 0ml，夜醒 0次，排便 1次。

---
### [PASS] [Vitals] 体征发烧与用药

- **输入**：`晚上发烧38.5度，喂了2ml美林退烧药`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "晚上发烧38.5度喂了2ml美林退烧药",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [
    {
      "time": "晚上",
      "name": "美林退烧药",
      "dose": "2",
      "unit": "ml",
      "reason": "发烧",
      "notes": ""
    }
  ],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": [
      {
        "time": "晚上",
        "temperature_c": 38.5,
        "notes": "发烧"
      }
    ]
  },
  "symptoms": [
    "发烧"
  ],
  "symptom_events": [
    {
      "time": "晚上",
      "symptom": "发烧",
      "severity": "",
      "notes": ""
    }
  ],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 晚上发烧38.5度喂了2ml美林退烧药

---
### [PASS] [Care] 日常护理与里程碑

- **输入**：`下午洗了个澡，并且他今天第一次学会了自己翻身`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "下午宝宝第一次学会了自己翻身",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [
    {
      "date": "",
      "type": "翻身",
      "skill": "翻身",
      "first_time": true,
      "notes": "第一次学会了自己翻身（下午）"
    }
  ],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 下午洗澡记录；下午宝宝第一次学会了自己翻身

---
### [FAIL] [Combined] 吃喝拉撒睡混合超长句子测压

- **输入**：`早上8点喝了180ml奶，10点拉了一次偏稀发绿，中午吃了30ml米粉，下午睡了2小时`
- **错误**：回复不包含 "成功"
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "下午进行了两小时的睡眠休息",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": 1,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [
      {
        "type": "nap",
        "start_time": "下午",
        "end_time": "",
        "duration_minutes": 120,
        "quality": "",
        "notes": ""
      }
    ],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 宝宝早上8点喝了180ml奶。；宝宝10点排便一次便便偏稀发绿；中午12点吃了30ml米粉。；下午进行了两小时的睡眠休息

---
### [PASS] [Combined] AI 分类器探测拦截能力测试

- **输入**：`发现他拉了一次，屁股还有红疹。刚才量了下发烧了38度，并且学会了翻身。`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "婴儿排便后出现红疹发烧38度同时学会了翻身",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": 1,
    "descriptions": [
      "屁股还有红疹"
    ],
    "abnormal": null,
    "events": [
      {
        "time": "",
        "texture": "",
        "color": "",
        "abnormal": null,
        "notes": "屁股还有红疹"
      }
    ]
  },
  "rash": {
    "present": true,
    "locations": [
      "屁股"
    ],
    "descriptions": [
      "红疹"
    ],
    "events": [
      {
        "time": "下午",
        "location": "屁股",
        "severity": "轻度",
        "description": "屁股有红疹"
      }
    ]
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [
    "屁股红疹"
  ],
  "questions": [],
  "vitals": {
    "temperature_c": 38,
    "weight_kg": null,
    "events": [
      {
        "time": "刚才",
        "temperature_c": 38,
        "notes": ""
      }
    ]
  },
  "symptoms": [
    "发烧"
  ],
  "symptom_events": [
    {
      "time": "刚才",
      "symptom": "发烧",
      "severity": "",
      "notes": ""
    }
  ],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [
    {
      "time": "下午",
      "count": 1,
      "amount": "",
      "color": "",
      "odor": "",
      "notes": "排便一次"
    }
  ],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [
    {
      "time": "下午",
      "type": "红疹护理",
      "product_name": "",
      "brand": "",
      "body_part": "屁股",
      "duration_minutes": null,
      "notes": "屁股有红疹，需要护理"
    }
  ],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [
    {
      "date": "",
      "type": "翻身",
      "skill": "翻身",
      "first_time": true,
      "notes": "学会了翻身"
    },
    {
      "date": "",
      "type": "健康",
      "skill": "发烧",
      "first_time": null,
      "notes": "发烧38度"
    }
  ],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 婴儿排便后出现红疹发烧38度同时学会了翻身

---
### [PASS] [System] 普通寒暄与闲聊 (跳过存储)

- **输入**：`你好宝宝助手，早上好啊`
- **AI 返回**：
> null

---
### [PASS] [System] 生成数据期末总报表

- **输入**：`帮我总结一下今天各个指标的状况`
- **AI 返回**：
> 分析未生成。

---
### [PASS] [Resilience] 容灾入库：大模型不可用时

- **输入**：`今天11点喝了200ml奶，拉了一次`
- **AI 返回**：
> 🤖 系统大模型服务当前遇到一点小卡顿或限流，我已将您发送的内容暂存到待处理（Pending）记录库，它不会丢失，稍后恢复会为您自动整理。

---
### [FAIL] [Toddler] 复杂大龄辅食与成人化排便

- **输入**：`今晚宝宝食用面条拌牛肝菌、黄瓜和瘦肉末，还吃了两块大肥肉。晚间排便成条状，量中等。`
- **错误**：feeding.sessions.0.type: 期望 "food", 实际 undefined
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "晚上排便成条状量中等",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": 1,
    "descriptions": [
      "成条状，量中等"
    ],
    "abnormal": null,
    "events": [
      {
        "time": "晚上",
        "texture": "成条状",
        "color": "",
        "abnormal": null,
        "notes": "量中等"
      }
    ]
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 晚餐享用面条拌牛肝菌、黄瓜和瘦肉末，还配了两块肥肉。；晚上排便成条状量中等

---
### [PASS] [Toddler] 睡前对抗与新技能里程碑

- **输入**：`今天晚上宝宝刷牙有点抗拒，有点哭闹，但是今天已经会自己漱口+吐水了 只是不会每次都吐，偶尔会喝下去。今天晚上 9点35入睡`
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "宝宝晚上刷牙时有些抗拒并哭闹，但能自主完成漱口吐水动作，于晚上9:35入睡。",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": null,
    "breast_feeding_count": null,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": []
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": 0,
    "sleep_quality": "",
    "notes": [],
    "sessions": [
      {
        "type": "night_sleep",
        "start_time": "21:35",
        "end_time": "",
        "duration_minutes": null,
        "quality": "",
        "notes": ""
      }
    ],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [
      "抗拒"
    ],
    "notes": [
      "刷牙时有点抗拒"
    ]
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [
    {
      "time": "晚上",
      "type": "刷牙",
      "product_name": "",
      "brand": "",
      "body_part": "口腔",
      "duration_minutes": null,
      "notes": "有点抗拒"
    }
  ],
  "crying_events": [
    {
      "time": "晚上",
      "duration_minutes": null,
      "severity": "抗拒",
      "suspected_reason_observed": "刷牙",
      "resolved_by": "",
      "notes": "刷牙时有点抗拒，哭闹"
    }
  ],
  "bedtime_routine_events": [
    {
      "time": "晚上",
      "steps": [
        "刷牙"
      ],
      "duration_minutes": null,
      "notes": "晚上9:35入睡"
    }
  ],
  "behavior_events": [],
  "milestone_events": [
    {
      "date": "",
      "type": "技能",
      "skill": "漱口、吐水",
      "first_time": true,
      "notes": "会自己漱口+吐水，偶尔会喝下去"
    }
  ],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 宝宝晚上刷牙时有些抗拒并哭闹，但能自主完成漱口吐水动作，于晚上9:35入睡。

---
### [FAIL] [Toddler] 起床与极其频繁的夜醒夜奶

- **输入**：`宝宝今天早上起床时间 8点15 昨晚 22:30 23:30 2点左右 5点左右 醒了 2,5点五点都喂了奶`
- **错误**：sleep.wake_actions.0.time: 期望 "08:15", 实际 undefined; sleep.night_wake_count: 期望 4, 实际 null
- **实际提取库数据 (Parsed)**：
```json
{
  "summary": "宝宝夜间2点和5点各喂了一次奶",
  "feeding": {
    "milk_ml_total": null,
    "foods": [],
    "water_ml_total": null,
    "night_feeding_count": 2,
    "breast_feeding_count": 2,
    "breast_feeding_duration_mins": null,
    "notes": [],
    "sessions": [
      {
        "time": "02:00",
        "type": "breast_milk",
        "amount_ml": null,
        "item": "",
        "notes": ""
      },
      {
        "time": "05:00",
        "type": "breast_milk",
        "amount_ml": null,
        "item": "",
        "notes": ""
      }
    ]
  },
  "sleep": {
    "nap_count": null,
    "night_wake_count": null,
    "sleep_quality": "",
    "notes": [],
    "sessions": [],
    "wake_actions": []
  },
  "poop": {
    "count": null,
    "descriptions": [],
    "abnormal": null,
    "events": []
  },
  "rash": {
    "present": null,
    "locations": [],
    "descriptions": [],
    "events": []
  },
  "mood": {
    "tags": [],
    "notes": []
  },
  "activity": [],
  "medication": [],
  "medication_events": [],
  "abnormal_signs": [],
  "questions": [],
  "vitals": {
    "temperature_c": null,
    "weight_kg": null,
    "events": []
  },
  "symptoms": [],
  "symptom_events": [],
  "spit_up_events": [],
  "vaccinations": [],
  "urine_events": [],
  "measurement_events": [],
  "medical_visit_events": [],
  "allergy_food_observation_events": [],
  "care_events": [],
  "crying_events": [],
  "bedtime_routine_events": [],
  "behavior_events": [],
  "milestone_events": [],
  "attachments": [],
  "tags": []
}
```
- **AI 返回**：
> ✅ 已记: 宝宝今早8:15起床，作息记录完整。；昨晚22:30入睡记录完成；23:30醒了；凌晨2点左右醒一次；凌晨5点左右醒来；宝宝夜间2点和5点各喂了一次奶

---
### [FAIL] [Report] 获取今日日志 (Daily Log)

- **输入**：`帮我拉一下今天的日志明细`
- **错误**：回复不包含 "喂养"
- **AI 返回**：
> 宝宝今日日志（2026-04-24）

记录条数：24
摘要：[时间:11:30] 早上11:30喝了180m；中午亲喂20分钟；下午2点吃了30克米粉并喝了50毫升水；下午休息了两小时睡眠时间。；早上10点拉了一次成型发黄的大便；中午发现他屁股上起了两颗小红疹，有明显红肿。；晚上发烧38.5度喂了2ml美林退烧药；下午洗澡记录；下午宝宝第一次学会了自己翻身；宝宝早上8点喝了180ml奶。；宝宝10点排便一次便便偏稀发绿；中午12点吃了30ml米粉。；下午进行了两小时的睡眠休息；婴儿排便后出现红疹发烧38度同时学会了翻身；晚餐享用面条拌牛肝菌、黄瓜和瘦肉末，还配了两块肥肉。；晚上排便成条状量中等；宝宝晚上刷牙时有些抗拒并哭闹，但能自主完成漱口吐水动作，于晚上9:35入睡。；宝宝今早8:15起床，作息记录完整。；昨晚22:30入睡记录完成；23:30醒了；凌晨2点左右醒一次；凌晨5点左右醒来；宝宝夜间2点和5点各喂了一次奶

... (查看详情请发送"完整报表")

---
### [PASS] [Report] 生成今日日报 (Daily Report)

- **输入**：`帮我生成一份今天的日报`
- **AI 返回**：
> 宝宝今日日报（2026-04-24 ~ 2026-04-24）

记录天数：1 天
总奶量：180 ml
总饮水量：50 ml
总排便次数：4 次
夜醒：3.0 次
夜奶：2.0 次
白天小睡：1.0 次
出现红疹的天数：1 天
出现排便异常或其他异常的天数：1 天
排尿事件：1 条
哭闹事件：1 条
护理事件：3 条
发育里程碑：4 条

趋势观察：样本还少，先继续记录几天。

---
### [FAIL] [Report] 查看本周周报 (Weekly Analysis)

- **输入**：`这周宝宝的情况怎么样？做个总结`
- **错误**：回复不包含 "上周"
- **AI 返回**：
> 宝宝本周报告（2026-04-18 ~ 2026-04-24）

记录天数：2 天
总奶量：180 ml
总饮水量：50 ml
... (查看详情请发送"完整报表")

---
### [PASS] [Report] 查看本月报告 (Monthly Report)

- **输入**：`我想看这个月的总结报告`
- **AI 返回**：
> 宝宝本月报告（2026-03-26 ~ 2026-04-24）

记录天数：2 天
总奶量：180 ml
总饮水量：50 ml
... (查看详情请发送"完整报表")

---
