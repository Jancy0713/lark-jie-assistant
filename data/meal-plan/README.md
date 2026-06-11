# 每日食谱项目数据目录

当前目录用于后续保存每日食谱项目的结构化数据。

当前主要入口先放在文档目录：

- `docs/meal-plan/user/fridge-inventory.md`
- `docs/meal-plan/user/plans/YYYY-MM/YYYY-MM-DD.md`
- `docs/meal-plan/ai/rolling-30-days.md`
- `docs/meal-plan/ai/inventory-maintenance.md`
- `docs/meal-plan/ai/daily-operation-rules.md`
- `docs/meal-plan/archives/YYYY-MM-summary.md`
- `docs/meal-plan/user/preferences-summary.md`

本目录保留给未来程序化入库使用。建议文件：

- `plans.jsonl`：计划食谱。
- `actuals.jsonl`：每天实际执行记录。
- `inventory-events.jsonl`：库存新增、消耗、确认还有、可能吃完。
- `preferences.jsonl`：稳定偏好、避雷和长期迭代结论。

当前先不创建空 JSONL 文件，避免误认为已有正式记录。

记录结构见：

- `docs/meal-plan/ai/recording-schema.md`
