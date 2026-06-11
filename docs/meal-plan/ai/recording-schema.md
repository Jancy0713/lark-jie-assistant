# 食谱记录 Schema 与模板

## 1. 记录目标

每日食谱项目需要同时记录“计划”“实际”和“库存变化”。

原因：

- 计划菜单用于保证营养轮换和备菜效率。
- 实际菜单用于反映家庭真实执行情况。
- 库存变化用于下一次生成 1-3 天食谱。
- 喜好和身体反馈用于后续迭代。

## 2. 建议数据文件

后续如果接入代码，建议使用 JSONL；当前文档结构先按 Markdown 维护：

- `docs/meal-plan/user/fridge-inventory.md`：当前冰箱库存。
- `docs/meal-plan/user/plans/YYYY-MM/YYYY-MM-DD.md`：每日计划和实际记录。
- `docs/meal-plan/ai/rolling-30-days.md`：近 30 天滚动索引。
- `docs/meal-plan/archives/YYYY-MM-summary.md`：超过 30 天后的月度归档摘要。
- `docs/meal-plan/user/preferences-summary.md`：长期偏好和避雷。

JSONL 可作为未来程序化入库方案，不作为当前主要入口。

## 3. 计划食谱记录结构

```json
{
  "id": "meal_plan_2026-06-08",
  "schema_version": "meal_plan.v1",
  "created_at": "2026-06-08T00:00:00.000+08:00",
  "date_key": "2026-06-08",
  "period": {
    "start_date": "2026-06-08",
    "end_date": "2026-06-08",
    "days": 1
  },
  "context": {
    "post_op_two_week_limit": true,
    "time_limit": "",
    "available_ingredients": [],
    "must_use_ingredients": [],
    "avoid_today": [],
    "family_absent": []
  },
  "nutrition_rotation": {
    "main_protein": "",
    "secondary_protein": "",
    "vegetable_focus": [],
    "weekly_coverage_notes": ""
  },
  "planned_dishes": [
    {
      "name": "",
      "type": "meat|mixed|vegetarian",
      "main_ingredients": [],
      "cooking_method": "",
      "adult_version_notes": "",
      "baby_version_notes": "",
      "mom_suitability": "ok|limit|avoid_temporarily|avoid",
      "mom_notes": "",
      "risk_notes": "",
      "substitutions": []
    }
  ],
  "prep_notes": "",
  "shopping_list": [],
  "open_questions": []
}
```

## 4. 实际执行记录结构

```json
{
  "id": "meal_actual_2026-06-08",
  "schema_version": "meal_actual.v1",
  "created_at": "2026-06-08T20:00:00.000+08:00",
  "date_key": "2026-06-08",
  "planned_plan_id": "meal_plan_2026-06-08",
  "actual_dishes": [
    {
      "name": "",
      "matched_planned_dish": "",
      "changed_from_plan": false,
      "change_reason": "",
      "ingredients_used": [],
      "baby_version_served": true,
      "mom_ate": true,
      "mom_notes": "",
      "leftovers": ""
    }
  ],
  "ratings": {
    "baby": {
      "score": null,
      "notes": ""
    },
    "mom": {
      "score": null,
      "notes": ""
    },
    "dad": {
      "score": null,
      "notes": ""
    },
    "grandma": {
      "score": null,
      "notes": ""
    }
  },
  "baby_feedback": {
    "ate_well": null,
    "texture_ok": null,
    "liked_ingredients": [],
    "disliked_ingredients": [],
    "notes": ""
  },
  "mom_feedback": {
    "comfort": "",
    "urinary_or_abdominal_discomfort": "",
    "digestive_notes": "",
    "notes": ""
  },
  "iteration_notes": {
    "keep": [],
    "adjust": [],
    "avoid_next_time": [],
    "new_preference_candidates": []
  },
  "inventory_update": {
    "consumed": [],
    "added": [],
    "still_available": [],
    "possibly_finished": [],
    "priority_next": []
  }
}
```

## 5. 喜好评分规则

建议使用 1-5 分：

- 5：很喜欢，下次可复做。
- 4：喜欢，小调整即可。
- 3：可以吃，无明显亮点。
- 2：勉强，不建议近期重复。
- 1：不喜欢，记录避雷。

宝宝评分可结合实际表现判断：

- 主动吃、吃得多、无明显抗拒：4-5。
- 吃了一些但兴趣一般：3。
- 明显吐出、拒绝、只挑某个食材：1-2，并记录原因。

## 6. 人工记录模板

```text
每日食谱实际记录:
日期:

计划菜单:
- 菜 1:
- 菜 2:
- 菜 3:

实际菜单:
- 菜 1:
- 菜 2:
- 菜 3:

变化原因:

喜好评分:
- 宝宝:
- 妈妈:
- 爸爸:
- 姥姥:

宝宝反馈:
- 吃得是否顺利:
- 口感软硬:
- 喜欢的食材:
- 不喜欢的食材:

妈妈反馈:
- 是否按限制吃:
- 是否有不适:
- 排便/尿路刺激相关备注:

冰箱更新:
- 今天消耗:
- 新增食材:
- 确认还有:
- 可能没有了:
- 需要优先吃:

下次迭代:
- 保留:
- 调整:
- 避开:
```

## 7. 后续 AI 复盘提示词

```text
请根据以下“计划食谱 + 实际执行记录 + 家庭反馈”，总结：

1. 今天哪些安排值得保留。
2. 哪些菜或做法需要调整。
3. 宝宝口感和食材偏好有没有新线索。
4. 妈妈饮食限制有没有踩线或需要更谨慎的点。
5. 下次制定食谱时应该更新哪些长期偏好。

请不要生成新食谱，只做复盘和长期偏好更新建议。
```
