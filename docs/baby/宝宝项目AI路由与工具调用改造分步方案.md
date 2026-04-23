# 宝宝项目 AI 路由与工具调用改造分步方案

## 1. 文档目标

本文档不是架构设计文档，而是基于《宝宝项目 AI 路由与工具调用设计方案》输出的直接实施方案。

本次改造遵循以下前提：

- 不保留兼容层
- 不为旧接口继续包装
- 不维护旧 intent 枚举
- 直接把当前实现收敛到最终目标形态

本方案的目标是把当前代码从：

- AI 分类 + 本地硬编码分发 + 多个专用回复函数

重构为：

- AI Router 输出 `intent + tool_call(arguments)`
- 本地 Tool Executor 执行统一固定接口
- 接口返回结构化结果
- 最终回复基于工具结果生成

---

## 2. 当前代码问题定位

结合当前代码，主要问题如下。

### 2.1 意图层级过细

当前 [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js) 中的 `classifyBabyMessageIntent()` 仍输出以下旧 intent：

- `get_usage`
- `get_status`
- `get_profile`
- `save_profile`
- `save_record`
- `save_standard_record`
- `get_daily_log`
- `get_daily_report`
- `get_weekly_report`
- `get_monthly_report`
- `ask_analysis`
- `other`

这与设计方案要求的 5 个一级意图不一致：

- `init`
- `record`
- `get_report`
- `analyze`
- `chat`

### 2.2 路由输出仍然是“分类结果”，不是“工具调用合同”

当前 AI 主要输出：

- `intent`
- `reason`
- `rewritten_text`

缺少：

- `tool_call.name`
- `tool_call.arguments`
- `reply_style`

因此当前 AI 还没有真正进入“参数抽取 + 工具调用”的阶段。

### 2.3 模块入口是硬编码 switch，不是统一执行器

当前 [apps/baby/module.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/module.js) 中的主流程仍然是：

- 先分类
- 再用 `switch(intent)` 调具体函数

这意味着：

- tool schema 没有成为唯一事实来源
- 新增能力时仍要继续堆 intent 分支
- AI 与本地接口之间仍是自然语言约定，不是结构化协议

### 2.4 本地能力是“面向回复”的，不是“面向接口”的

当前 service/report/analysis 的核心导出仍以用户回复为中心：

- `saveBabyRecord()`
- `saveBabyStandardRecord()`
- `getBabyDailyLogReply()`
- `getBabyDailyReportReply()`
- `getBabyWeeklyReportReply()`
- `getBabyMonthlyReportReply()`
- `getBabyAnalysisReply()`

这些函数直接返回文本，不符合后续统一工具接口要求。

### 2.5 `save_record` 协议未统一

当前记录入口分裂成两套：

- 自然语言记录
- 标准化记录

但目标协议要求统一为：

- 一个 `save_record`
- 支持 `input_mode`
- 支持 `records[]`
- 单条和批量统一走数组

### 2.6 `get_report` 仍然拆散

当前日报、周报、月报、今日日志分别是不同函数。

目标应该是一个统一接口：

- `get_report`

通过参数区分：

- `report_type`
- `start_date`
- `end_date`
- `format`

### 2.7 `get_metrics` 能力已存在但没有提升为正式接口

[apps/baby/query.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/query.js) 已具备分析指标查询能力，但当前它只是内部模块，不是正式 tool。

### 2.8 `analyze` 还没有实现“先查再答”

当前 [apps/baby/analysis.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/analysis.js) 已经部分查询 metrics，但整体仍然是“分析回复函数”，不是标准执行模板。

目标应为：

- AI Router 抽取分析参数
- 本地先调用 `get_report` / `get_metrics`
- AI 基于查询结果输出分析回复

---

## 3. 目标代码形态

本次改造完成后，宝宝项目的主链路应固定为：

```text
用户消息
  -> AI Router
  -> Router JSON(intent + tool_call + reply_style)
  -> Tool Executor
  -> Tool Result(JSON)
  -> Reply Builder
  -> 用户回复
```

固定一级意图只保留：

- `init`
- `record`
- `get_report`
- `analyze`
- `chat`

固定工具只保留：

- `get_profile`
- `upsert_profile`
- `save_record`
- `get_report`
- `get_metrics`

其中：

- `chat` 不调用业务工具
- `analyze` 第一阶段不单独落地 `analyze_records`，直接走 `get_report` + `get_metrics` + AI 分析生成

---

## 4. 改造原则

### 4.1 直接替换旧路由

以下内容直接删除，不保留兼容映射：

- 旧 intent 枚举
- 旧 `switch(intent)` 分发逻辑
- `save_standard_record` 作为一级能力的存在
- `get_daily_log` / `get_daily_report` / `get_weekly_report` / `get_monthly_report` 作为一级 intent 的存在

### 4.2 先改协议，再改执行层

顺序必须是：

1. 先定义 Router 输出协议
2. 再定义 Tool Schema
3. 再实现 Tool Executor
4. 再改写具体 service/report/analysis

不能一边保留旧 intent，一边补新 tool_call。

### 4.3 业务读写都必须通过固定工具

最终不允许 AI 直接决定：

- 是否保存成功
- 日报内容
- 周报内容
- 分析结论中的事实部分

这些都必须来自本地结构化工具结果。

---

## 5. 分步实施方案

下面的步骤是推荐的实际开发顺序。

每一步都应单独可提交、可验证。

### Step 1：重写 Router 输出协议

#### 目标

把当前 `classifyBabyMessageIntent()` 改造成真正的 Router：

- 不再输出旧 intent
- 直接输出最终协议 JSON

#### 要改的文件

- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)

#### 具体动作

1. 删除旧 intent 枚举说明
2. 将 Router 输出格式改为：

```json
{
  "intent": "record",
  "reason": "用户在记录宝宝当天情况",
  "tool_call": {
    "name": "save_record",
    "arguments": {}
  },
  "reply_style": "brief"
}
```

3. 强制只允许 5 个一级意图
4. Router prompt 中直接暴露工具名和参数要求
5. `record` 场景必须输出 `records[]`
6. `get_report` 场景必须输出 `report_type + 日期范围 + format`
7. `analyze` 场景必须输出：
   - `question`
   - `start_date`
   - `end_date`
   - `analysis_focus`
   - `required_reports`
   - `required_metrics`

#### 本步产出

- 一个新的 `routeBabyMessage()`，返回 Router JSON

#### 验证标准

- 输入记录类消息时，返回 `intent=record`
- 输入日报类消息时，返回 `intent=get_report`
- 输入趋势分析类消息时，返回 `intent=analyze`
- `chat` 场景 `tool_call` 为 `null`

---

### Step 2：定义统一 Tool Schema 和 Executor

#### 目标

在本地建立唯一的工具调用入口。

#### 要改的文件

- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)
- [apps/baby/module.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/module.js)

#### 具体动作

1. 新增 tool registry
2. 明确每个 tool 的入参和返回结构
3. 新增 `executeBabyTool({ toolCall, message })`
4. 所有业务能力都只能从这个执行器进入

#### 统一工具清单

##### `get_profile`

请求：

```json
{
  "chat_id": "string"
}
```

##### `upsert_profile`

请求：

```json
{
  "chat_id": "string",
  "profile": {}
}
```

##### `save_record`

请求：

```json
{
  "chat_id": "string",
  "source_message_id": "string",
  "input_mode": "text|structured",
  "records": []
}
```

##### `get_report`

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

##### `get_metrics`

请求：

```json
{
  "chat_id": "string",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "metrics": []
}
```

#### 本步产出

- 工具执行器
- 工具参数校验入口
- Router 与 Executor 串联起来的骨架

#### 验证标准

- 路由结果进入统一 executor 后可以正确执行
- 无法直接从模块入口调用旧回复函数

---

### Step 3：重构 `save_record` 为唯一记录入口

#### 目标

完全移除“标准记录”和“普通记录”两条平行主链路，统一为一个 `save_record`。

#### 要改的文件

- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)
- [apps/baby/parser.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/parser.js)
- [apps/baby/report.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/report.js)

#### 具体动作

1. 删除对外导出的：
   - `saveBabyRecord`
   - `saveBabyStandardRecord`
2. 新增统一实现：
   - `saveRecordTool(arguments)`
3. `records[]` 成为唯一输入协议
4. `input_mode=text` 时：
   - 对每条 `records[i].text` 做解析
   - 保存 event
   - 聚合 daily record
5. `input_mode=structured` 时：
   - 直接接受 `records[i].record`
   - 保存 event
   - 聚合 daily record
6. 支持一次输入多条记录
7. 支持一次输入跨多个日期
8. 返回统一结果：

```json
{
  "ok": true,
  "saved_count": 2,
  "date_keys": ["2026-04-21"],
  "events": [],
  "daily_snapshots": []
}
```

#### 需要删除的旧概念

- “标准记录”作为单独一级命令语义
- `save_standard_record` 作为工具名

它之后只应作为 `save_record.input_mode=structured` 的一种输入方式存在。

#### 本步产出

- `save_record` 成为唯一记录工具

#### 验证标准

- 单条记录可保存
- 批量记录可保存
- 结构化记录可保存
- 返回值是 JSON 结果，不是文本回复

---

### Step 4：重构 `get_report` 为唯一报表入口

#### 目标

彻底取消日报/周报/月报/今日日志四套导出函数的一级地位。

#### 要改的文件

- [apps/baby/report.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/report.js)
- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)

#### 具体动作

1. 删除对外导出的：
   - `getBabyDailyLogReply`
   - `getBabyDailyReportReply`
   - `getBabyWeeklyReportReply`
   - `getBabyMonthlyReportReply`
2. 新增统一实现：
   - `getReportTool(arguments)`
3. 用 `report_type` 区分：
   - `daily_log`
   - `daily_report`
   - `weekly_report`
   - `monthly_report`
   - `range_report`
4. 返回统一结构：

```json
{
  "ok": true,
  "report_type": "daily_report",
  "range": {
    "start_date": "2026-04-21",
    "end_date": "2026-04-21"
  },
  "summary": "string",
  "stats": {},
  "records": [],
  "rendered_text": "string"
}
```

5. `rendered_text` 继续保留，但只作为结果字段，不再是函数本体返回值
6. 周报和月报的对比逻辑继续保留，但放到 `get_report` 内部

#### 本步产出

- `get_report` 成为唯一报表工具

#### 验证标准

- 今日日志、今日日报、本周报告、本月报告都只通过 `get_report` 获取
- 本地返回结构化数据 + `rendered_text`

---

### Step 5：把 `get_metrics` 提升为正式工具

#### 目标

把 [apps/baby/query.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/query.js) 从内部能力提升为正式接口。

#### 要改的文件

- [apps/baby/query.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/query.js)
- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)

#### 具体动作

1. 明确对外导出 `getMetricsTool(arguments)`
2. 统一请求结构：

```json
{
  "chat_id": "string",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "metrics": []
}
```

3. 明确返回结构：

```json
{
  "ok": true,
  "start_date": "2026-04-01",
  "end_date": "2026-04-21",
  "metrics": {}
}
```

4. 把指标合法性校验前移到 tool executor

#### 本步产出

- `get_metrics` 正式可被 Router 调用

#### 验证标准

- `analyze` 场景不再直接从 analysis 模块私下取指标
- 指标查询通过统一工具执行

---

### Step 6：重写 `analyze` 执行模板

#### 目标

把当前“分析回复函数”重构成“分析编排流程”。

#### 要改的文件

- [apps/baby/analysis.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/analysis.js)
- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)

#### 具体动作

1. `analysis.js` 不再对外暴露 `getBabyAnalysisReply()`
2. 改成一个分析编排器，例如：
   - `runBabyAnalysisFlow()`
3. 输入来自 Router 的 tool arguments：
   - `question`
   - `start_date`
   - `end_date`
   - `analysis_focus`
   - `required_reports`
   - `required_metrics`
4. 执行顺序固定为：
   - 先查 `get_report`
   - 再查 `get_metrics`
   - 再将结构化结果送给 AI
   - AI 输出最终分析文本
5. AI prompt 中明确：
   - 只能基于查询结果回答
   - 不能把相关性说成因果
   - 不能做医疗诊断

#### 本步产出

- 标准化的 analyze 执行流

#### 验证标准

- 分析问题会先发生结构化查询
- AI 分析使用的是工具结果，不是直接自由发挥

---

### Step 7：重写 `module.js` 主入口

#### 目标

让 `apps/baby/module.js` 只负责主流程编排，不再负责业务 switch。

#### 要改的文件

- [apps/baby/module.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/module.js)

#### 具体动作

1. 删除旧的 intent switch
2. 主链路改为：
   - 读取用户文本
   - 调 Router
   - 做初始化前置校验
   - 调 Tool Executor
   - 调 Reply Builder
3. `chat` 直接短回复
4. `init / record / get_report / analyze` 全部走统一执行器

#### Reply Builder 规则

##### `record`

基于 `save_record` 返回值生成：

- 已保存
- 条数
- 日期
- 摘要
- 当日累计

##### `get_report`

优先返回 `rendered_text`

##### `analyze`

直接返回 AI 生成的分析文本

##### `init`

返回档案查看或保存结果

#### 本步产出

- 更薄的入口模块
- 更清晰的主链路

#### 验证标准

- `module.js` 中不再存在大量业务 intent 分支

---

### Step 8：清理旧函数和旧命名

#### 目标

彻底移除已经被新架构替代的旧接口和旧命名，避免项目再次回退。

#### 要改的文件

- [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)
- [apps/baby/report.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/report.js)
- [apps/baby/analysis.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/analysis.js)
- [apps/baby/module.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/module.js)
- [scripts/test-note-smoke.js](/Users/wangwenjie/project/lark-jie-assistant/scripts/test-note-smoke.js)

#### 必删内容

- 旧 intent 文案
- 旧分类 prompt 示例
- `save_standard_record`
- `get_daily_log`
- `get_daily_report`
- `get_weekly_report`
- `get_monthly_report`
- `ask_analysis`

#### 本步产出

- 代码命名和架构语言与设计方案完全一致

#### 验证标准

- 全项目搜索不再保留旧 intent 名称

---

### Step 9：补齐测试

#### 目标

测试从“旧命令回复测试”升级为“路由协议 + 工具协议 + 最终回复”三层测试。

#### 要改的文件

- [scripts/test-note-smoke.js](/Users/wangwenjie/project/lark-jie-assistant/scripts/test-note-smoke.js)

#### 新测试分层

##### Router 测试

验证 AI 输出：

- intent 是否正确
- tool_call.name 是否正确
- tool_call.arguments 是否符合 schema

##### Tool 测试

验证：

- `save_record`
- `get_report`
- `get_metrics`
- `upsert_profile`
- `get_profile`

是否返回正确 JSON 结构。

##### Reply 测试

验证：

- `record` 最终回复
- `get_report` 最终回复
- `analyze` 最终回复

是否基于工具结果生成。

#### 本步产出

- 新 smoke test
- 删除基于旧 intent 命名的断言

#### 验证标准

- 新测试不依赖旧接口命名
- 改造后的主链路可回归验证

---

## 6. 推荐开发顺序

如果按工程风险和产出效率排序，推荐这样做：

1. Step 1：重写 Router 输出协议
2. Step 2：定义 Tool Schema 和 Executor
3. Step 3：重构 `save_record`
4. Step 4：重构 `get_report`
5. Step 5：提升 `get_metrics`
6. Step 6：重写 `analyze`
7. Step 7：重写 `module.js`
8. Step 8：清理旧代码
9. Step 9：补测试

这个顺序的原因是：

- Router 和 Executor 是骨架，必须先立住
- `save_record` 和 `get_report` 是主业务链路，优先级最高
- `get_metrics` 成本低，但能为 `analyze` 铺路
- `analyze` 要依赖前面的结构化工具
- 入口改写必须放在核心工具稳定之后
- 清理和测试应在主链路稳定后统一做

---

## 7. 文件级改造建议

### [apps/baby/module.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/module.js)

改造后职责：

- 主入口编排
- 初始资料存在性校验
- 调 Router
- 调 Executor
- 调 Reply Builder

不再承担：

- 大量业务 intent switch
- 业务级文本拼装

### [apps/baby/service.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/service.js)

改造后职责：

- Router
- Tool registry
- Tool executor
- 参数校验
- Profile / Record / Report / Metrics / Analyze 的统一服务出口

### [apps/baby/parser.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/parser.js)

改造后职责：

- 自然语言记录解析
- 结构化记录输入标准化
- `save_record` 内部依赖

### [apps/baby/report.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/report.js)

改造后职责：

- daily record 聚合
- `get_report` 工具实现
- `record` 回复需要的 snapshot 生成

### [apps/baby/query.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/query.js)

改造后职责：

- `get_metrics` 工具实现
- 指标目录暴露

### [apps/baby/analysis.js](/Users/wangwenjie/project/lark-jie-assistant/apps/baby/analysis.js)

改造后职责：

- `analyze` 编排
- 组织 AI 分析 prompt
- 输出最终分析文本

---

## 8. 本次改造中的明确不做项

为了避免范围失控，本轮明确不做以下内容：

- 不增加兼容旧 intent 的映射层
- 不保留旧回复函数作为双轨逻辑
- 不新增 `analyze_records` 正式工具
- 不在本轮扩展新的业务类目
- 不对非宝宝模式做统一抽象

---

## 9. 里程碑定义

### 里程碑 A：Router 和 Executor 落地

达成标准：

- 已只有 5 个一级意图
- 已存在 `tool_call`
- 已存在统一 executor

### 里程碑 B：记录和报表统一

达成标准：

- 已只有一个 `save_record`
- 已只有一个 `get_report`
- 返回值已结构化

### 里程碑 C：分析链路闭环

达成标准：

- `analyze` 已先查后答
- `get_metrics` 已成为正式工具

### 里程碑 D：旧代码清理完成

达成标准：

- 旧 intent 名称已清除
- 测试已全部迁移

---

## 10. 结论

这次改造不适合做“兼容演进”，而适合做“直接切换”。

原因很明确：

- 当前没有正式上线包袱
- 当前旧接口命名已经偏离最终设计
- 如果继续叠兼容层，只会把宝宝项目拖成双轨系统

因此最合理的做法是：

- 先改 Router 协议
- 再立 Tool Executor
- 然后把记录、报表、分析三条主链路统一到固定工具
- 最后删除旧命名和旧分支

后续实施时，应严格以本文件的步骤顺序推进，不要跳步做局部修修补补。
