# 每日食谱项目数据目录

当前目录保存每日食谱项目的机器可读数据层。人类可读记录仍在 `docs/meal-plan`。

## 当前文件

- `events.jsonl`：后续增量事实日志，记录计划、实际执行、库存变化、反馈和临时限制。
- `snapshot.json`：当前推荐所需的可信状态快照。
- `dish-memory.json`：轻量候选菜库，用于优先复用真实可执行或已验证的家常菜。
- `recommendation-context.md`：由脚本生成的 AI 推荐上下文，默认不要手工编辑。

## 人类可读入口

- `docs/meal-plan/user/fridge-inventory.md`
- `docs/meal-plan/user/plans/YYYY-MM/YYYY-MM-DD.md`
- `docs/meal-plan/ai/rolling-30-days.md`
- `docs/meal-plan/user/preferences-summary.md`

## 设计文档

- `docs/superpowers/specs/2026-06-25-meal-plan-data-layer-design.md`
