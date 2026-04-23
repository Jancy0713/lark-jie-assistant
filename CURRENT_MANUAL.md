# Feishu Personal Assistant 当前功能说明书

## 1. 项目定位

这个项目是一个运行在飞书里的个人助理机器人。

它当前的目标不是做通用问答，也不是做重度研究，而是做这几件事：

- 记录灵感
- 记录待办
- 保存长段原文和背景说明
- 保存参考结论
- 查询当日和近期记录
- 在固定时间生成每日日报

系统设计上采用“本地确定性逻辑优先，AI 作为补充”的原则：

- 高确定性的指令优先走本地逻辑
- 只有开放式聊天和少数轻量提炼环节会调用 AI

对于宝宝助手这条链路，还增加一条专门规则：

- 单聊消息和群聊 `@机器人` 消息，在“非显式命令”的情况下，应先走同一套 AI 意图判断
- AI 先判断这是“应该入库的宝宝记录”还是“查询/总结/分析请求”
- 如果本地模型判断不准，优先修改提示词与判断说明，不优先堆更多话术排除规则

## 2. 当前支持的用户能力

### 2.1 确定性命令

以下命令由本地代码直接处理，不依赖 AI：

- `使用说明`
- `idea: ...`
- `todo: ...`
- `note: ...`
- `reference: ...`
- `灵感列表`
- `待办记录`
- `archive <关键词>`
- `今日日报`

说明：

- `idea:` 保存灵感
- `todo:` 保存待办
- `note:` 保存长段原文，并在保存后尝试做 AI 提炼
- `reference:` 保存参考信息或结论
- `灵感列表` 列出当前 chat 下未归档的 idea
- `待办记录` 列出当前 chat 下未归档的 todo
- `archive <关键词>` 按关键词匹配并立即归档
- `今日日报` 读取当天数据并生成固定格式日报

### 2.2 自由聊天

当用户输入不匹配上述固定命令时，消息会走 Hermes CLI。

这部分用于：

- 普通对话
- 轻量助手回复
- 非固定格式的开放式回答

## 3. 哪些环节用了 AI，哪些没有

### 3.1 明确使用 AI 的环节

1. 非固定命令的自由聊天
2. `note:` 保存后的轻量提炼

### 3.2 明确不使用 AI 的环节

1. 指令识别
2. `idea:` / `todo:` / `reference:` 的保存
3. `灵感列表` / `待办记录` 的读取
4. `archive <关键词>` 的归档执行
5. 每日日报的结构化生成
6. 原始消息、本地条目、状态文件的读写

### 3.3 `note:` 的混合流程

`note:` 是当前唯一的 hybrid 流程：

1. 先本地保存原文
2. 再调用 Hermes 做轻量提炼
3. 如果提炼成功，则回填摘要、TODO、想法
4. 如果提炼失败，原文依然保留，只是没有提炼结果

这意味着：

- 存储可靠性依赖本地文件，不依赖 AI 成功
- AI 只负责“增强可读性和可追踪性”，不负责决定是否保存

## 4. 消息处理主流程

运行主流程在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:1)。

当前链路如下：

1. 飞书长连接收到 `im.message.receive_v1`
2. 系统检查事件去重
3. 系统检查消息是否过旧
4. 仅处理文本消息
5. 解析飞书消息体中的文本内容
6. 先把原始消息写入 `data/raw-messages.jsonl`
7. 尝试匹配本地确定性命令
8. 如果命中固定命令，则本地直接返回
9. 如果没命中固定命令，则调用 Hermes CLI
10. 最终通过飞书 SDK 回复消息

## 5. 当前功能的实现细节

### 5.1 飞书接入

飞书接入使用的是官方 Node SDK：

- `lark.Client` 用于发消息和回复消息
- `lark.WSClient` 用于长连接收消息
- `EventDispatcher` 用于注册 `im.message.receive_v1`

对应代码在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:74)。

### 5.2 事件去重与过期消息过滤

这两个环节是本地逻辑：

- 事件去重：避免同一事件被重复处理
- 过期消息过滤：跳过超过窗口期的旧消息

当前参数：

- 去重 TTL：5 分钟
- 过期消息窗口：10 分钟

对应代码在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:11) 和 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:849)。

### 5.3 原始消息落盘

每条有效文本消息都会先保存到本地原始日志：

- 文件：`data/raw-messages.jsonl`
- 内容：事件 ID、消息 ID、chat ID、文本原文、原始 content 等

对应入口在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:349)。

### 5.4 固定命令处理

固定命令处理逻辑在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:285)。

规则是：

- 先 `trim`
- 用正则匹配命令前缀或整句
- 命中后直接走本地函数

这部分不依赖 AI。

### 5.5 结构化数据保存

结构化记录统一写入：

- `data/items.jsonl`

每条记录至少包含这些字段：

- `id`
- `created_at`
- `updated_at`
- `category`
- `status`
- `title`
- `summary`
- `content`
- `chat_id`
- `source`

当前 category 主要包括：

- `idea`
- `todo`
- `notes`
- `reference`

基础存储方法在 [lib/storage.js](/Users/wangwenjie/project/lark-jie-assistant/lib/storage.js:1)。

### 5.6 `note:` 的 AI 提炼

`note:` 的处理入口仍在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:307)，但保存后会进入补充提炼流程。

提炼逻辑在：

- [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:542)
- [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:596)

当前提炼要求是：

- 输出中文简短摘要
- 提取明确可执行的 TODO
- 提取值得继续展开的想法
- 返回 JSON

提炼成功后，会在原记录上补充这些字段：

- `ai_summary`
- `extracted_todos`
- `extracted_ideas`
- `enrichment_status`
- `enrichment_model`
- `enrichment_updated_at`

提炼失败时，会补充：

- `enrichment_status: "failed"`
- `enrichment_error`

### 5.7 自由聊天的 AI 调用

自由聊天调用本地 Hermes CLI。

当前调用方式：

```bash
hermes -p feishu-assistant chat -q "<prompt>" -Q
```

其中：

- `-p` 指定 Hermes profile
- `chat` 表示对话模式
- `-q` 传入单次问题
- `-Q` 尽量只输出最终文本，避免 CLI 装饰内容干扰飞书回复

通用调用封装在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:657)。

### 5.8 归档

当前归档仍然是纯本地即时执行：

1. 在当前 chat 的 active 项里查找关键词
2. 找到第一条命中项
3. 直接把 `status` 改成 `archived`
4. 写回 `data/items.jsonl`

对应代码在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:419)。

注意：

- 现在还没有确认流程
- 只会归档命中的第一条

### 5.9 每日日报

每日日报是固定格式、脚本生成，不走 AI。

相关逻辑分两层：

1. 定时触发逻辑在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:464)
2. 报告内容生成脚本在 [scripts/generate-daily-report.js](/Users/wangwenjie/project/lark-jie-assistant/scripts/generate-daily-report.js:1)

日报会读取：

- 当日原始消息
- 当日新增 idea
- 当日新增 todo
- 当日新增 notes
- 当日新增 reference
- 当日 archived 项

然后输出为：

- `data/reports/YYYY-MM-DD.md`

并且在定时发送时推送到绑定 chat。

## 6. 当前脚本与入口

### 6.1 启动脚本

项目启动入口是 [start.sh](/Users/wangwenjie/project/lark-jie-assistant/start.sh:1)。

它会：

1. 定位项目根目录
2. 读取 `.env.local`
3. 检查 `FEISHU_APP_ID`
4. 检查 `FEISHU_APP_SECRET`
5. 执行 `node app.js`

### 6.2 可用 npm scripts

定义在 [package.json](/Users/wangwenjie/project/lark-jie-assistant/package.json:2)。

- `npm run start`
  启动机器人
- `npm run report:daily`
  生成当天日报
- `npm run report:today`
  同上，等价入口
- `npm run check`
  执行 `node --check app.js`
- `npm run test:smoke`
  执行 note 流程的本地 smoke test

### 6.3 测试脚本

当前已有一份轻量 smoke test：

- [scripts/test-note-smoke.js](/Users/wangwenjie/project/lark-jie-assistant/scripts/test-note-smoke.js:1)

它不连飞书、不调用真实 Hermes，而是通过 stub 验证：

1. `note:` 提炼成功时，记录会被保存并带有 enrichment 字段
2. `note:` 提炼失败时，记录仍会被保存，并标记失败状态

## 7. 当前数据文件说明

### 7.1 `data/raw-messages.jsonl`

用途：

- 保存收到的原始文本消息
- 用于后续审计、排查和日报统计

### 7.2 `data/items.jsonl`

用途：

- 保存结构化条目
- 是当前项目最核心的业务数据文件

### 7.3 `data/state.json`

用途：

- 保存运行态信息

当前典型字段包括：

- `daily_report_chat_id`
- `last_daily_report_date`
- `last_daily_report_sent_at`
- `processed_event_ids`

### 7.4 `data/reports/YYYY-MM-DD.md`

用途：

- 保存日报生成结果

## 8. 当前环境变量

### 8.1 必填

- `FEISHU_APP_ID`
- `FEISHU_APP_SECRET`

### 8.2 可选

- `FEISHU_DOMAIN`
- `FEISHU_LOG_LEVEL`
- `HERMES_PROFILE`
- `HERMES_MODEL`
- `HERMES_PROVIDER`
- `HERMES_TIMEOUT_MS`
- `ASSISTANT_TIMEZONE`
- `DAILY_REPORT_HOUR`
- `DAILY_REPORT_MINUTE`

默认值逻辑在 [app.js](/Users/wangwenjie/project/lark-jie-assistant/app.js:31)。

## 9. 当前已实现能力的边界

当前版本已经能用，但边界很明确：

- `archive <关键词>` 还是立即归档，没有确认
- `灵感列表` 和 `待办记录` 只支持基础列出，不支持复杂检索
- 只有 `note:` 做了 AI 提炼，`idea:` 和 `reference:` 还没有增强
- 日报是固定模板，不包含 AI 总结段
- 只处理文本消息，不处理图片、文件、卡片
- AI 当前通过本地 Hermes CLI 调用，依赖本机模型/服务可用

## 10. 建议如何理解当前系统

如果只用一句话概括当前实现，可以理解为：

“这是一个以本地 JSONL 存储为核心、以固定命令为主、以 Hermes 作为轻量补充能力的飞书个人助理机器人。”

对于后续开发，建议继续坚持这条边界：

- 存储先确定性
- AI 只做补充，不做主裁决
- 重要路径尽量可脚本化、可回放、可测试
