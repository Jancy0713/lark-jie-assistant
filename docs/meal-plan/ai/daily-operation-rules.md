# 每日操作规则

本文件给 AI 使用，用于处理用户每天晚上的同步。

## 1. 处理顺序

收到“每日食谱项目”相关消息后：

1. 判断用户是在更新库存、同步实际菜单、调整某天食谱，还是生成未来 1-3 天。
2. 读取 `../user/fridge-inventory.md`。
3. 读取 `../user/preferences-summary.md`。
4. 读取 `../shared/family-profile.md`。
5. 读取 `../shared/food-safety-rules.md`。
6. 读取 `rolling-30-days.md`。
7. 读取最近 3-7 天的 `../user/plans/YYYY-MM/YYYY-MM-DD.md`。
8. 如有超过 30 天的每日记录，按 `archive-policy.md` 做归档摘要。
9. 更新库存、每日文档、滚动记录。
10. 再生成或调整食谱。

完成每日同步后，应运行或等待本地数据层更新：

1. 新增结构化事实到 `data/meal-plan/events.jsonl`。
2. 更新 `data/meal-plan/snapshot.json`。
3. 更新 `data/meal-plan/dish-memory.json` 中的最近出现日期和反馈。
4. 运行 `npm run meal-plan:context -- --date YYYY-MM-DD` 生成推荐上下文。
5. 生成食谱后，可用 `npm run meal-plan:check -- --file <plan.json> --date YYYY-MM-DD` 做规则检查。

## 2. 每日文档维护

每日文档位置：

```text
../user/plans/YYYY-MM/YYYY-MM-DD.md
```

每日文档应尽量包含：

- 计划菜单
- 宝宝专用菜
- 实际菜单
- 冰箱消耗和新增
- 家人喜好反馈
- 妈妈身体反馈
- 下次迭代

用户只说“今天吃了什么”时，应补到当天文件的实际记录部分。

用户只说“明天想调整”时，应改对应明天文件的计划部分。

## 3. 库存更新

库存更新规则见 `inventory-maintenance.md`。

关键点：

- 不编造数量。
- 不安排“可能没有了”的食材。
- “确认还有”要把食材放回可用库存。
- “需要优先吃”要放到库存页顶部。

## 4. 生成新食谱

默认生成明天 1 天。

用户明确要求时，可以生成 2-3 天。

不要默认生成 1-2 周。

生成时优先参考：

- 最新库存
- 前几天实际吃的
- 近 30 天频率
- 家庭偏好
- 宝宝鱼虾频率
- 妈妈当前限制

## 5. 回复用户

回复应简洁说明：

- 已更新什么。
- 明天/未来几天建议吃什么。
- 哪些库存被优先消耗。
- 哪些食材暂时不安排以及原因。

不要把后台规则复述给用户。
