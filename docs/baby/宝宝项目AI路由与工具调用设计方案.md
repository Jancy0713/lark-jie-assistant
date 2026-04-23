# 宝宝项目 AI 路由与工具调用设计方案

## 1. 文档目标

本文档用于统一宝宝项目后续的 AI 接入方式，明确以下问题：

- 一级意图应该如何收敛
- 每种意图的固定执行模板是什么
- 本地能力应该暴露成哪些固定接口
- 每个接口的参数与返回 schema 如何定义
- AI 应如何基于 schema 进行参数抽取和调用

本文档是架构设计文档，不是改造实施清单。

---

## 2. 设计原则

宝宝项目后续 AI 路由必须遵守以下原则：

1. AI 负责理解，不负责直接执行业务
- AI 的职责是意图识别、参数抽取、结果组织
- AI 不应绕过本地接口直接“脑补”业务结果

2. 本地接口负责真实数据读写
- 记录入库、日报周报月报查询、指标统计都必须通过本地固定接口完成
- AI 只能基于接口返回的数据进行简短回复或分析

3. 先路由，后执行，最后回复
- 第一步：AI 输出结构化路由结果
- 第二步：本地执行固定接口
- 第三步：AI 或本地模板根据执行结果生成用户可读回复

4. schema 优先于自然语言约束
- 不能只依赖 prompt 告诉 AI “大概怎么做”
- 必须给 AI 明确的接口 schema 和 tool-call 输出格式

5. 宝宝项目优先稳定，不优先开放聊天
- `record`、`get_report`、`analyze` 是核心
- `chat` 是兜底，不应污染主流程

---

## 3. 总体架构

建议统一成四层流程：

1. 用户输入
2. AI 一级意图识别与参数抽取
3. 本地固定接口执行
4. AI 或本地模板生成最终回复

对应的运行链路为：

```text
用户消息
  -> AI Router
  -> 输出 intent + tool_call(arguments)
  -> 本地校验参数
  -> 调用固定接口
  -> 获取结构化结果
  -> 生成简短回复 / 分析回复
```

---

## 4. 一级意图

建议宝宝项目只保留以下 5 个一级意图。

### 4.1 `init`

用于：

- 查看宝宝档案
- 初始化宝宝档案
- 更新宝宝档案

示例：

- `宝宝档案`
- `宝宝初始化`
- `更新出生日期为 2025-11-01`

### 4.2 `record`

用于记录当天事实性内容。

示例：

- `今天晚上 9 点 35 入睡`
- `晚上拉了一次，成条状，量中等`
- `刷牙有点抗拒，有点哭闹`

说明：

- `record` 允许一次输入一条或多条内容
- 多条输入可能是自然语言并列，也可能明确是数组形式

### 4.3 `get_report`

用于获取已有数据的日志、日报、周报、月报或范围汇总。

示例：

- `今日日报`
- `按时间线拉一下今天明细`
- `这周总结一下`
- `本月报告`

### 4.4 `analyze`

用于基于已有记录做趋势判断、关联观察、专项分析。

示例：

- `最近夜醒是不是变多了`
- `腹泻和这几天吃的东西有没有关系`
- `最近哭闹有没有变多`

说明：

- `analyze` 可以依赖 `get_report`
- `analyze` 也可以依赖 `get_metrics`
- 但不能跳过本地查询直接自由回答

### 4.5 `chat`

用于兜底闲聊或非业务输入。

示例：

- `谢谢`
- `你是谁`
- 与宝宝记录无关的闲聊

说明：

- `chat` 不入库
- `chat` 不触发报告查询

---

## 5. 一级意图路由输出协议

AI Router 不应直接输出用户回复，而应先输出固定 JSON。

建议统一输出格式：

```json
{
  "intent": "record",
  "reason": "用户在描述当天宝宝状态，适合入库",
  "tool_call": {
    "name": "save_record",
    "arguments": {}
  },
  "reply_style": "brief"
}
```

字段说明：

- `intent`
  一级意图，只允许 `init`、`record`、`get_report`、`analyze`、`chat`

- `reason`
  给本地日志用，简短说明分类原因

- `tool_call.name`
  本次应调用的固定接口名

- `tool_call.arguments`
  调用参数，必须符合对应 schema

- `reply_style`
  最终回复风格，可选 `brief`、`structured`、`warm_brief`

如果意图是 `chat`，则可以不带工具调用：

```json
{
  "intent": "chat",
  "reason": "普通闲聊，不需要读写业务数据",
  "tool_call": null,
  "reply_style": "brief"
}
```

---

## 6. 固定执行模板

每个一级意图都要有固定执行模板，AI 不能越权。

### 6.1 `init` 执行模板

步骤：

1. AI 判断是查看档案还是更新档案
2. 如果是查看档案，调用 `get_profile`
3. 如果是更新档案，调用 `upsert_profile`
4. 本地返回结构化结果
5. 最终回复使用本地模板或 AI 简短改写

约束：

- AI 不直接编造档案信息
- 所有档案字段都来自输入或本地数据

### 6.2 `record` 执行模板

步骤：

1. AI 判断输入是单条记录还是批量记录
2. AI 抽取 `save_record` 所需参数
3. 调用 `save_record`
4. 本地完成：
   - 事件入库
   - 结构化解析
   - 当日聚合更新
5. 本地返回保存结果
6. 最终回复输出：
   - 已保存
   - 日期
   - 记录数 / 事件 ID
   - 简短摘要
   - 当日累计

约束：

- AI 不直接写最终业务结果
- AI 不直接跳过 `save_record`
- 批量输入必须拆成数组传给本地接口

### 6.3 `get_report` 执行模板

步骤：

1. AI 判断用户要什么报告
2. AI 抽取：
   - `report_type`
   - `start_date`
   - `end_date`
   - `format`
3. 调用 `get_report`
4. 本地返回结构化报表结果
5. 最终回复：
   - 默认优先返回 `rendered_text`
   - 如果用户要求“简短一点”“口语化一点”，可以让 AI 基于返回数据重新组织文案

约束：

- AI 不得绕过 `get_report` 自己生成日报 / 周报 / 月报
- AI 只能在本地查询结果基础上改写

### 6.4 `analyze` 执行模板

步骤：

1. AI 判断是否属于分析问题
2. AI 抽取：
   - `question`
   - `time_range`
   - `analysis_focus`
   - `required_reports`
   - `required_metrics`
3. 本地先调用：
   - `get_report`
   - 或 `get_metrics`
   - 或两者组合
4. 将查询结果作为上下文返回给 AI
5. AI 按固定分析模板输出：
   - 先直接回答
   - 再列关键事实
   - 最后说明不能确定的地方

约束：

- AI 不能用模糊印象回答
- 分析必须以本地数据结果为依据
- 不能把相关性说成因果
- 不能做医疗诊断

### 6.5 `chat` 执行模板

步骤：

1. 不调用业务接口
2. 直接短回复

约束：

- 不入库
- 不查报告
- 不更新聚合数据

---

## 7. 本地固定接口清单

建议后续本地能力统一为以下接口。

### 7.1 `get_profile`

用途：

- 获取宝宝档案

请求：

```json
{
  "chat_id": "string"
}
```

返回：

```json
{
  "ok": true,
  "profile": {
    "name": "string",
    "birth_date": "YYYY-MM-DD",
    "gender": "string",
    "gestational_age": "string",
    "birth_weight_kg": 3.2,
    "birth_height_cm": 50,
    "allergy_notes": "string",
    "medical_notes": "string"
  }
}
```

### 7.2 `upsert_profile`

用途：

- 初始化或更新宝宝档案

请求：

```json
{
  "chat_id": "string",
  "profile": {
    "name": "string",
    "birth_date": "YYYY-MM-DD",
    "gender": "string",
    "gestational_age": "string",
    "birth_weight_kg": 3.2,
    "birth_height_cm": 50,
    "allergy_notes": "string",
    "medical_notes": "string"
  }
}
```

返回：

```json
{
  "ok": true,
  "profile": {
    "name": "string",
    "birth_date": "YYYY-MM-DD",
    "gender": "string",
    "gestational_age": "string",
    "birth_weight_kg": 3.2,
    "birth_height_cm": 50,
    "allergy_notes": "string",
    "medical_notes": "string"
  }
}
```

### 7.3 `save_record`

用途：

- 保存一条或多条宝宝记录

说明：

- 这是最核心接口
- 必须支持单条和批量
- 批量是正式需求，不是兼容需求

请求：

```json
{
  "chat_id": "string",
  "source_message_id": "string",
  "input_mode": "text|structured",
  "records": [
    {
      "text": "string",
      "date_hint": "YYYY-MM-DD",
      "time_hint": "HH:mm",
      "source": "feishu"
    }
  ]
}
```

其中：

- `records` 至少 1 条
- 即使只有 1 条，也统一用数组

如果是标准结构化模式：

```json
{
  "chat_id": "string",
  "source_message_id": "string",
  "input_mode": "structured",
  "records": [
    {
      "date_key": "YYYY-MM-DD",
      "record": {
        "summary": "string",
        "feeding": {},
        "sleep": {},
        "poop": {},
        "rash": {},
        "mood": {},
        "activity": [],
        "medication": [],
        "abnormal_signs": [],
        "questions": [],
        "vitals": {},
        "symptoms": [],
        "tags": []
      }
    }
  ]
}
```

返回：

```json
{
  "ok": true,
  "saved_count": 2,
  "date_keys": ["2026-04-21"],
  "events": [
    {
      "event_id": "baby_evt_xxx",
      "date_key": "2026-04-21",
      "parse_status": "completed|fallback|standardized|failed",
      "summary": "string"
    }
  ],
  "daily_snapshots": [
    {
      "date_key": "2026-04-21",
      "milk_ml_total": 0,
      "night_wake_count": 0,
      "poop_count": 1
    }
  ]
}
```

设计要求：

- 本地负责逐条保存和逐日聚合
- AI 只负责把输入整理成 `records[]`
- 后端必须容忍一次输入跨多个日期

### 7.4 `get_report`

用途：

- 统一获取今日日志、今日日报、周报、月报、时间范围汇总

请求：

```json
{
  "chat_id": "string",
  "report_type": "daily_log|daily_report|weekly_report|monthly_report|range_report",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "format": "summary|timeline|table"
}
```

说明：

- `daily_log` 侧重明细 / 时间线
- `daily_report` 侧重当天总结
- `weekly_report`、`monthly_report` 是预置范围
- `range_report` 预留给未来自定义区间查询

返回：

```json
{
  "ok": true,
  "report_type": "daily_report",
  "range": {
    "start_date": "2026-04-21",
    "end_date": "2026-04-21"
  },
  "summary": "string",
  "stats": {
    "recorded_days": 1,
    "milk_total": 0,
    "water_total": 0,
    "poop_total": 1,
    "night_wake_total": 0,
    "night_feed_total": 0,
    "nap_total": 0
  },
  "records": [],
  "rendered_text": "给用户直接看的文本"
}
```

设计要求：

- `rendered_text` 始终保留，便于直接返回
- `summary`、`stats`、`records` 始终结构化，便于 AI 后加工

### 7.5 `get_metrics`

用途：

- 提供面向分析场景的专项统计结果

请求：

```json
{
  "chat_id": "string",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "metrics": [
    "night_wake_total",
    "milk_total",
    "poop_abnormal_days"
  ]
}
```

返回：

```json
{
  "ok": true,
  "start_date": "2026-04-01",
  "end_date": "2026-04-21",
  "metrics": {
    "night_wake_total": 4,
    "milk_total": 980,
    "poop_abnormal_days": 2
  }
}
```

### 7.6 `analyze_records`

用途：

- 预留统一分析接口

说明：

- 第一阶段不一定必须实现
- 第一阶段可以先采用：
  - `get_report`
  - `get_metrics`
  - AI 生成分析结论

如果后续需要固化，可定义：

```json
{
  "chat_id": "string",
  "question": "string",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "analysis_focus": ["sleep", "feeding", "poop"]
}
```

---

## 8. AI 可见的接口 schema 组织方式

AI 侧不应只看到自然语言说明，还应看到结构化接口定义。

建议为 AI 提供一份“工具合同”，至少包含以下内容：

1. 接口名
2. 接口用途
3. 必填参数
4. 参数枚举值
5. 返回字段说明
6. 每种意图允许调用哪些接口

建议给 AI 的描述样式如下：

### 8.1 `save_record`

- 用途：保存一条或多条宝宝记录
- 仅允许在 `record` 意图下调用
- 输入必须使用 `records[]`
- `records[]` 至少 1 条
- 如果用户一次说了多组记录，必须拆成多条

### 8.2 `get_report`

- 用途：获取日志 / 日报 / 周报 / 月报
- 仅允许在 `get_report` 和 `analyze` 意图下调用
- 不能跳过该接口直接编写报告

### 8.3 `get_metrics`

- 用途：获取分析指标
- 仅允许在 `analyze` 意图下调用

---

## 9. AI Router 的 prompt 约束建议

AI Router 的提示词必须明确以下规则：

1. 你的任务是分类和参数抽取，不是直接回答用户
2. 你只能输出 JSON
3. 你不能虚构接口参数
4. 你不能跳过固定接口
5. 如果用户要求日报 / 周报 / 月报，必须调用 `get_report`
6. 如果用户在描述事实记录，必须调用 `save_record`
7. 如果用户一次说多组内容，必须输出 `records[]`
8. 如果用户在做趋势判断或因果询问，优先走 `analyze`

建议 Router 输出示例：

```json
{
  "intent": "get_report",
  "reason": "用户在查看今日日报",
  "tool_call": {
    "name": "get_report",
    "arguments": {
      "chat_id": "oc_xxx",
      "report_type": "daily_report",
      "start_date": "2026-04-21",
      "end_date": "2026-04-21",
      "format": "summary"
    }
  },
  "reply_style": "brief"
}
```

批量记录输出示例：

```json
{
  "intent": "record",
  "reason": "用户一次输入了两组当天记录，适合批量入库",
  "tool_call": {
    "name": "save_record",
    "arguments": {
      "chat_id": "oc_xxx",
      "source_message_id": "om_xxx",
      "input_mode": "text",
      "records": [
        {
          "text": "晚上 9 点 35 入睡",
          "date_hint": "2026-04-21",
          "time_hint": "21:35",
          "source": "feishu"
        },
        {
          "text": "晚上拉了一次，成条状，量中等",
          "date_hint": "2026-04-21",
          "time_hint": "",
          "source": "feishu"
        }
      ]
    }
  },
  "reply_style": "brief"
}
```

---

## 10. 最终回复生成规则

接口执行后，最终回复应遵循以下规则。

### 10.1 `record` 最终回复

优先使用本地模板，包含：

- 已保存
- 保存条数
- 日期
- 摘要
- 当日累计

AI 只允许做轻微润色，不允许改动事实。

### 10.2 `get_report` 最终回复

优先返回本地 `rendered_text`。

只有在用户明确要求特殊表达时，才允许 AI 改写，但必须完全基于接口返回值。

### 10.3 `analyze` 最终回复

AI 使用固定分析模板：

1. 先直接回答问题
2. 再给关键事实
3. 最后说明暂时不能确定的部分

禁止：

- 编造样本外结论
- 做医疗诊断
- 把相关性说成因果

---

## 11. 降级与兜底策略 (Fallback Strategy)

在 AI 路由服务不可用（如网络限流、大模型宕机、全局开关关闭）时，系统**不再提供另一套基于格式前缀的本地降级业务指令系统**（例如废弃旧版带前缀的如 `宝宝记录:`、`今日日志:`、`宝宝档案:` 等本地硬匹配）。这能彻底避免双轨制导致业务逻辑“打架”以及维护成本翻倍。

降级处理规则如下：
1. **系统级命令前置**：对于纯本地的、非写数据的系统支持指令（如 `使用说明`、`系统状态`），必须前置在 AI 路由之前进行拦截处理。
2. **免判断入库 (Pending)**：如果 AI 路由抛出异常或返回空（说明无法理解意图），直接拦截该条用户的消息文本，将其强行调用 `save_record` 并且使用 `input_mode: "pending"` （或直接作为 text），将 `parse_status` 记为 `pending` 裸存入块。
3. **友好提示**：返回文案提示用户：“系统服务目前正忙（或已离线），已将您的消息暂存。等系统恢复后会自动整理。”
基于以上，任何普通消息都能留下快照等待 AI 恢复，不再需要用户刻意记死两套命令用法。

---

## 12. 与当前实现的差距

当前项目已经部分接近该方案，但还没有完全落到位。

### 已接近的部分

- 已有 AI 分类逻辑
- 已有本地记录 / 报表 / 分析模块
- 已有基础数据聚合链路

### 还不一致的部分

- 当前 AI 主要只返回 `intent`
- 还没有统一成 `intent + tool_call(arguments)`
- 当前本地路由仍存在较多硬编码命令判断
- `get_report` 还没有完全统一成单一接口
- `record` 目前还没有正式按 `records[]` 作为核心输入协议

---

## 13. 推荐的最终形态

宝宝项目建议最终收敛为以下稳定模式：

1. 一级意图固定为：
- `init`
- `record`
- `get_report`
- `analyze`
- `chat`

2. AI 只负责：
- 意图识别
- 参数抽取
- 结果组织

3. 本地固定接口负责：
- 入库
- 查询
- 聚合
- 指标计算

4. AI 与本地之间只交换结构化 schema，不交换模糊自然语言约定

---

## 14. 本文档结论

宝宝项目后续应从“AI 分类 + 本地硬编码路由”的半成品形态，收敛为“AI 路由 + 固定工具调用 + 结构化 schema + 结果驱动回复”的完整架构。

这套架构的核心价值是：

- 路由清晰
- 联调稳定
- 数据可信
- AI 可控
- 后续扩展日报、周报、月报、分析能力时不会继续失控

本文档确认后，再进入下一阶段的改造方案设计。
