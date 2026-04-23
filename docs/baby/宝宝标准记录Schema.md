# 宝宝标准记录 Schema

## 1. 目标

这份 schema 用于统一宝宝记录模块的入库结构。

无论输入来源是：

- 飞书自然语言 `宝宝记录: ...`
- 飞书标准化输入 `宝宝标准记录: ...`
- 后续微信小程序表单
- 后续 AI 对自然语言的结构化提取

最终都应落到同一套事件级数据结构中。

原则是：

- AI 负责理解自然语言并生成结构化对象
- 脚本负责校验 schema、兜底、入库和聚合
- 数据库设计优先覆盖日常高频场景，并为后续扩展预留字段

## 2. 存储层级

当前建议保留两层：

### 2.1 事件层

每次用户发来一条记录，保存一条事件。

文件：

- `data/baby/events.jsonl`

事件层保留：

- 原始文本
- AI 结构化结果
- 结构化状态
- 原始上下文

### 2.2 日聚合层

把同一天多个事件聚合成一个日视图。

文件：

- `data/baby/daily.jsonl`

日聚合层用于：

- 今日日志
- 周报
- 月报
- 分析前的快速统计

## 3. 事件层顶级结构

```json
{
  "id": "baby_evt_xxx",
  "schema_version": "baby_record.v2",
  "created_at": "2026-04-21T07:00:00.000Z",
  "updated_at": "2026-04-21T07:00:00.000Z",
  "chat_id": "oc_xxx",
  "source": "feishu",
  "source_message_id": "om_xxx",
  "date_key": "2026-04-21",
  "raw_text": "今天 7 点喝奶 180ml，10 点拉了一次偏稀……",
  "parse_status": "completed",
  "parse_error": "",
  "parsed": {}
}
```

## 4. `parsed` 标准结构

```json
{
  "summary": "",
  "feeding": {
    "milk_ml_total": null,
    "water_ml_total": null,
    "night_feeding_count": null,
    "foods": [],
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
  "attachments": [],
  "tags": []
}
```

## 5. 字段说明

### 5.1 `summary`

用途：

- 事件级简短摘要
- 用于生成今日日志和分析上下文

要求：

- 1 到 2 句话
- 不要编造未出现的信息

### 5.2 `feeding`

#### 当前核心字段

- `milk_ml_total`
- `water_ml_total`
- `night_feeding_count`
- `foods`
- `notes`

#### 扩展字段

- `sessions`

`sessions` 中每一项建议结构：

```json
{
  "time": "07:00",
  "type": "milk",
  "amount_ml": 180,
  "item": "",
  "notes": ""
}
```

支持的 `type` 建议包括：

- `milk`
- `water`
- `food`
- `snack`
- `other`

### 5.3 `sleep`

#### 当前核心字段

- `nap_count`
- `night_wake_count`
- `sleep_quality`
- `notes`

#### 扩展字段

- `sessions`

`sessions` 中每一项建议结构：

```json
{
  "type": "nap",
  "start_time": "13:20",
  "end_time": "14:10",
  "duration_minutes": 50,
  "quality": "",
  "notes": ""
}
```

支持的 `type` 建议包括：

- `nap`
- `night_sleep`
- `night_wake`

也建议支持：

- `wake_actions`

每一项建议结构：

```json
{
  "time": "03:00",
  "action": "奶哄",
  "duration_minutes": 15,
  "notes": ""
}
```

### 5.4 `poop`

#### 当前核心字段

- `count`
- `descriptions`
- `abnormal`

#### 扩展字段

- `events`

`events` 中每一项建议结构：

```json
{
  "time": "10:20",
  "texture": "偏稀",
  "color": "发绿",
  "abnormal": true,
  "notes": ""
}
```

### 5.5 `rash`

#### 当前核心字段

- `present`
- `locations`
- `descriptions`

#### 扩展字段

- `events`

`events` 中每一项建议结构：

```json
{
  "time": "",
  "location": "脖子",
  "severity": "轻微",
  "description": "有一点小红疹"
}
```

### 5.6 `mood`

当前建议：

- `tags` 记录简短标签
- `notes` 记录无法结构化但值得保留的描述

常见标签包括：

- `精神好`
- `精神一般`
- `烦躁`
- `哭闹`
- `开心`
- `兴奋`

### 5.7 `activity`

记录当天活动关键词，例如：

- `玩了`
- `出门`
- `散步`
- `洗澡`
- `爬`
- `翻身`

### 5.8 `medication`

记录用药或补充剂，例如：

- `益生菌`
- `维生素D`
- `药膏`

也建议记录事件级字段 `medication_events`：

```json
{
  "time": "21:00",
  "name": "退烧药",
  "dose": "2.5",
  "unit": "ml",
  "reason": "体温偏高",
  "notes": ""
}
```

### 5.9 `abnormal_signs`

记录需要重点关注但未必能归入某个单字段的异常，例如：

- `发烧`
- `咳嗽`
- `吐奶`
- `腹泻`
- `便秘`

### 5.10 `questions`

记录家长显式提出的问题，例如：

- `今天夜醒变多是不是和吃奶少有关`

### 5.11 `vitals`

预留健康指标字段。

当前建议先支持：

- `temperature_c`
- `weight_kg`

也建议事件级字段 `vitals.events`：

```json
{
  "time": "20:30",
  "temperature_c": 37.8,
  "notes": "睡前测量"
}
```

### 5.12 `symptoms`

记录其他症状标签，例如：

- `流鼻涕`
- `咳嗽`
- `吐奶`
- `鼻塞`

也建议记录 `symptom_events`：

```json
{
  "time": "18:00",
  "symptom": "咳嗽",
  "severity": "轻微",
  "notes": ""
}
```

### 5.13 `spit_up_events`

记录吐奶事件。

```json
{
  "time": "08:10",
  "amount": "少量",
  "after_feeding_minutes": 10,
  "notes": ""
}
```

### 5.14 `attachments`

预留多媒体记录位，后续如果支持图片或文件，可以存结构化附件引用。

### 5.15 `tags`

记录便于后续检索的通用标签。

### 5.16 `vaccinations`

记录疫苗接种事件。

每一项建议结构：

```json
{
  "date": "2026-04-21",
  "time": "09:30",
  "name": "十三价",
  "dose": "第2针",
  "site": "左腿",
  "reaction": "轻微哭闹",
  "notes": ""
}
```

这个字段很重要，因为后续可以分析：

- 接种后几天是否发烧
- 接种后是否更容易哭闹
- 接种后睡眠和吃奶是否变化

## 6. 当前已支持 vs 后续预留

### 6.1 当前代码已支持入库和聚合的核心字段

- `summary`
- `feeding.milk_ml_total`
- `feeding.water_ml_total`
- `feeding.night_feeding_count`
- `feeding.foods`
- `feeding.notes`
- `sleep.nap_count`
- `sleep.night_wake_count`
- `sleep.sleep_quality`
- `sleep.notes`
- `poop.count`
- `poop.descriptions`
- `poop.abnormal`
- `rash.present`
- `rash.locations`
- `rash.descriptions`
- `mood.tags`
- `mood.notes`
- `activity`
- `medication`
- `abnormal_signs`
- `questions`

### 6.2 当前代码会保留，但聚合还未深度使用的扩展字段

- `feeding.sessions`
- `sleep.sessions`
- `sleep.wake_actions`
- `poop.events`
- `rash.events`
- `medication_events`
- `vitals`
- `vitals.events`
- `symptoms`
- `symptom_events`
- `spit_up_events`
- `vaccinations`
- `attachments`
- `tags`

这部分字段可以先入库，后续继续增强聚合和分析逻辑。

## 7. 标准化输入建议

在没有 AI 时，推荐使用标准化输入测试存储链路。

当前推荐格式：

```text
宝宝标准记录: 日期: 2026-04-21；奶量ml: 200；喝水ml: 70；夜奶次数: 1；白天小睡次数: 2；夜醒次数: 3；排便次数: 1；排便描述: 偏稀,发绿；红疹: 有；红疹部位: 脖子；食物: 米粉,香蕉；情绪: 精神好；活动: 玩了

也支持更细的事件级字段：

```text
宝宝标准记录: 日期: 2026-04-21；奶量ml: 200；食物: 米粉,香蕉；喂养记录: 时间:07:00,类型:milk,ml:180,备注:早奶 | 时间:12:30,类型:food,食物:米粉,备注:午饭；睡眠记录: 类型:nap,开始:13:00,结束:14:10,分钟:70,评价:还可以 | 类型:night_wake,开始:03:00,分钟:15,备注:醒来要奶；夜醒处理: 时间:03:00,处理:奶哄,分钟:15,备注:吃奶后再睡；排便事件: 时间:10:20,性状:偏稀,颜色:发绿,异常:有 | 时间:18:40,性状:正常,颜色:黄,异常:无；红疹事件: 时间:16:00,部位:脖子,程度:轻微,描述:有一点小红疹；疫苗记录: 日期:2026-04-21,时间:09:30,疫苗:十三价,剂次:第2针,部位:左腿,反应:轻微哭闹；用药事件: 时间:21:00,药物:退烧药,剂量:2.5,单位:ml,原因:体温偏高；体温事件: 时间:20:30,体温:37.8,备注:睡前测量；症状事件: 时间:18:00,症状:咳嗽,程度:轻微；吐奶事件: 时间:08:10,量:少量,喂后分钟:10
```

约定：

- 多个事件用 `|` 分隔
- 单个事件内部字段用 `,` 分隔
- 键值用 `:` 或 `：`
```

## 8. AI 结构化要求

当自然语言走 AI 结构化时，建议要求 AI：

- 严格输出 JSON
- 严格遵守本 schema
- 不编造时间、数量、诊断结论
- 未提到字段返回 `null` 或空数组
- 尽量把信息拆到对应字段，不要全塞到 summary

## 9. 分析层约束

后续 `宝宝分析` 应遵循：

- 事实和数字由本地统计提供
- AI 只基于检索结果回答
- AI 不能把相关性说成因果
- AI 不能输出医疗诊断
- 证据不足时必须明确说明

## 10. 后续重点迭代方向

最值得继续迭代的是：

1. 扩充事件级细节字段覆盖率
2. 提高 AI 对自然语言的结构化质量
3. 增强日聚合逻辑，充分利用 `sessions/events`
4. 用更丰富的结构数据支撑分析层

核心目标不是让脚本猜得更准，而是让 AI 按统一 schema 尽量把更多场景沉淀成结构化数据。

## 11. 下一批建议纳入的高价值场景

下面这些场景，建议优先纳入 schema。

### 11.1 直接属于记录层的事件

这些应该直接入库，不应等分析时再猜。

#### `urine_events`

用于记录排尿或尿布情况。

建议字段：

- `time`
- `count`
- `amount`
- `color`
- `odor`
- `notes`

适用场景：

- 排尿次数
- 尿布很满/较少
- 尿色偏黄

#### `measurement_events`

用于记录身体测量数据。

建议字段：

- `date`
- `time`
- `weight_kg`
- `height_cm`
- `head_circumference_cm`
- `notes`

适用场景：

- 身高
- 体重
- 头围

#### `medical_visit_events`

用于记录就医或门诊。

建议字段：

- `date`
- `time`
- `hospital`
- `department`
- `reason`
- `doctor_advice`
- `diagnosis_text`
- `notes`

注意：

- `diagnosis_text` 只是记录医生说法或病历文本
- 不是系统自己推断出来的诊断

#### `allergy_food_observation_events`

用于记录新增食物和过敏观察。

建议字段：

- `date`
- `time`
- `food`
- `is_new_food`
- `reaction`
- `severity`
- `notes`

适用场景：

- 今天第一次吃鸡蛋
- 吃完后脸红
- 新增某种辅食后大便变化

#### `care_events`

这类前面已经有建议，现在建议明确包含更多护理行为：

- 洗澡
- 户外
- 晒太阳
- 抚触
- 按摩
- 捏脊
- 护肤
- 护臀

建议字段：

- `time`
- `type`
- `product_name`
- `brand`
- `body_part`
- `duration_minutes`
- `notes`

#### `crying_events`

用于记录哭闹事件。

建议字段：

- `time`
- `duration_minutes`
- `severity`
- `suspected_reason_observed`
- `resolved_by`
- `notes`

注意：

- `suspected_reason_observed` 是家长观察到的可能原因
- 不是系统分析结论

#### `bedtime_routine_events`

用于记录睡前流程。

建议字段：

- `time`
- `steps`
- `duration_minutes`
- `notes`

`steps` 可包括：

- 洗澡
- 抚触
- 喝奶
- 讲故事
- 哄睡

#### `behavior_events`

用于记录特殊行为或疑似异常行为。

建议字段：

- `time`
- `behavior`
- `count`
- `duration_minutes`
- `severity`
- `context`
- `notes`

适用场景：

- 总挠后背
- 频繁眨眼
- 反复揉眼睛
- 抓耳朵

#### `milestone_events`

用于记录学习进步和发育里程碑。

建议字段：

- `date`
- `type`
- `skill`
- `first_time`
- `notes`

适用场景：

- 第一次叫爸爸妈妈
- 学会翻身
- 学会挥手

### 11.2 属于档案层的数据

这些不属于每日事件，建议单独存放。

#### `baby_profile`

建议字段：

- `name`
- `birth_date`
- `gender`
- `gestational_age`
- `birth_weight_kg`
- `birth_height_cm`
- `allergy_notes`
- `medical_notes`

用途：

- 计算月龄
- 给后续分析提供年龄背景
- 给后续接参考标准留接口

### 11.3 属于分析层，不应直接当事实入库的内容

下面这类内容更适合由分析层推断，不应作为“事实字段”直接写死。

#### 夜醒原因判断

例如：

- 饿
- 热
- 鼻塞
- 打疫苗后不舒服
- 未知

这类内容原则上属于分析结论，不应在没有明确证据时直接当成事实入库。

更合理的做法是：

1. 记录层保留“可观察事实”
   例如：
   - 夜醒时间
   - 是否吃奶
   - 是否抱哄
   - 是否鼻塞
   - 当天是否打疫苗
   - 当天是否发烧

2. 分析层再结合这些事实给出：
   - 更像是饿醒
   - 可能和鼻塞有关
   - 可能和疫苗后不舒服有关
   - 暂时无法判断

### 11.4 建议的实现优先级

如果分批做，建议优先顺序如下：

1. `behavior_events`
2. `care_events`
3. `urine_events`
4. `crying_events`
5. `bedtime_routine_events`
6. `measurement_events`
7. `allergy_food_observation_events`
8. `medical_visit_events`
9. `milestone_events`
10. `baby_profile`

原因：

- 前 5 项最直接影响日常问题分析
- 中间几项增强健康与饮食观察
- `baby_profile` 很重要，但可以先作为单独模块做
