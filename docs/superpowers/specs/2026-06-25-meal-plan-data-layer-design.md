# Meal Plan Data Layer Design

## Goal

Build a local, machine-readable data layer for the meal-plan project so AI recommendations can use stable state instead of rereading long Markdown history every time.

The system should improve three recurring failures:

- Generated dishes look like arbitrary ingredient mashups.
- Recent meals and planned-but-not-executed meals are confused.
- Preference and rotation rules are too implicit for the AI to apply reliably.

Markdown remains the human-facing record. `data/meal-plan` becomes the machine-facing state used to prepare concise recommendation context.

## Scope

This design covers the first data-layer version only:

- Create a trusted initial snapshot from current meal-plan docs.
- Add lightweight structured files under `data/meal-plan`.
- Add a light dish memory, not a full recipe database.
- Generate a short recommendation context package for AI use.
- Define configurable rotation rules for dish names, proteins, vegetables, flavors, and baby fish/shrimp goals.

This design does not yet implement Feishu deterministic commands. Those can be added after the data layer proves useful.

## Current Problem

The existing project already has strong written rules:

- `docs/meal-plan/ai/generation-rules.md`
- `docs/meal-plan/ai/daily-operation-rules.md`
- `docs/meal-plan/ai/rolling-30-days.md`
- `docs/meal-plan/user/fridge-inventory.md`
- `docs/meal-plan/user/preferences-summary.md`
- daily plan files under `docs/meal-plan/user/plans/YYYY-MM/`

The issue is not lack of rules. The issue is that the rules and facts are mostly natural language:

- Inventory priority is embedded in Markdown tables and notes.
- Actual meals, planned meals, skipped meals, and shifted plans share the same daily files.
- Preferences mix stable rules, recent feedback, temporary restrictions, and one-off comments.
- Frequency rules are written as prose, so the AI must infer counts and exceptions every time.

The data layer should convert the current meal-planning state into compact, queryable facts.

## Chosen Approach

Use **event log + current snapshot + lightweight dish memory + generated context**.

This is intentionally smaller than a full database:

- JSONL keeps daily incremental facts append-only and easy to inspect.
- JSON snapshots make current state quick for tools and AI to read.
- Dish memory captures proven dish patterns without requiring full recipes.
- Markdown context keeps the final AI prompt readable.

## Files

### `data/meal-plan/events.jsonl`

Append-only event log for future structured updates.

Each line is one event:

```json
{
  "id": "meal_evt_2026-06-25_actual_001",
  "schema_version": "meal_event.v1",
  "created_at": "2026-06-25T21:00:00.000+08:00",
  "date_key": "2026-06-25",
  "type": "actual",
  "source": {
    "kind": "markdown",
    "path": "docs/meal-plan/user/plans/2026-06/2026-06-25.md"
  },
  "dishes": [
    {
      "name": "茄汁鳕鱼",
      "meal_role": "baby_dedicated",
      "status": "served",
      "main_proteins": ["fish"],
      "main_vegetables": ["tomato"],
      "flavor_tags": ["tomato_sweet_sour"],
      "notes": "宝宝实际吃了；其他家庭餐未记录"
    }
  ],
  "inventory_delta": {
    "consumed": [],
    "added": [],
    "confirmed_available": [],
    "possibly_finished": [],
    "priority_next": []
  },
  "feedback": [],
  "temporary_restrictions": [
    {
      "subject": "family",
      "start_date": "2026-06-26",
      "end_date": "2026-07-02",
      "rule": "no_spicy",
      "reason": "爸爸术后恢复"
    },
    {
      "subject": "baby",
      "start_date": "2026-06-25",
      "end_date": null,
      "rule": "avoid_sour_and_scratchy_food",
      "reason": "宝宝口腔溃疡"
    }
  ],
  "notes": ""
}
```

Event `type` values:

- `planned`: a generated plan.
- `actual`: what was actually served.
- `inventory`: inventory-only update.
- `feedback`: preference or acceptance feedback.
- `restriction`: temporary health or household restriction.

Planned-but-not-executed meals must be represented as `status: "planned"` or `status: "skipped"`, never as `served`.

### `data/meal-plan/snapshot.json`

Current state used before each recommendation.

Top-level shape:

```json
{
  "schema_version": "meal_snapshot.v1",
  "updated_at": "2026-06-25T22:00:00.000+08:00",
  "as_of_date": "2026-06-25",
  "inventory": {
    "priority": [],
    "refrigerated": [],
    "frozen": [],
    "pantry": [],
    "sauces": [],
    "possibly_unavailable": []
  },
  "recent_served": {
    "dishes": [],
    "proteins": [],
    "vegetables": [],
    "flavors": []
  },
  "weekly_goals": {
    "baby_fish_served_dates": [],
    "baby_shrimp_served_dates": [],
    "egg_served_dates": [],
    "shiitake_served_dates": []
  },
  "temporary_restrictions": [],
  "rotation_rules": {},
  "open_questions": []
}
```

The snapshot should not contain a hard-coded dish-level pause list. For example, "鱼香肉丝近期暂停" should stay as an ordinary historical note or feedback item, not a core state field. The core state only needs active temporary restrictions and rotation facts.

### `data/meal-plan/dish-memory.json`

Lightweight candidate dish memory.

It should answer: "What proven or acceptable dish patterns can we reuse before inventing a new combination?"

Example:

```json
{
  "schema_version": "dish_memory.v1",
  "updated_at": "2026-06-25T22:00:00.000+08:00",
  "dishes": [
    {
      "name": "普宁豆酱炒番薯叶",
      "category": "trusted",
      "meal_roles": ["vegetarian"],
      "main_proteins": [],
      "main_vegetables": ["番薯叶"],
      "flavor_tags": ["bean_paste", "savory"],
      "method_tags": ["stir_fry"],
      "liked_by": ["family"],
      "warnings": ["豆酱偏咸，少量使用，不额外加盐"],
      "suitable_for_baby": false,
      "mom_suitability": "limit",
      "last_served_date": "2026-06-16",
      "repeat_after_days": 7,
      "notes": "有番薯叶库存时可优先复做，但不要高频"
    }
  ]
}
```

Dish categories:

- `trusted`: feedback was clearly good.
- `acceptable`: can repeat with minor adjustments.
- `experimental`: user mentioned or tried once, but not proven.
- `avoid_recently`: not a permanent ban, but should be avoided until rotation allows.
- `avoid_by_default`: stable dislike or safety boundary.

This is not a full recipe database. It does not need exact grams or detailed steps.

### `data/meal-plan/recommendation-context.md`

Generated short context for the AI.

It should be the default file AI reads before generating a new meal plan. It should fit in roughly 1-2 screens.

Recommended sections:

```markdown
# Meal Recommendation Context

Date target: 2026-06-26

## Active Temporary Restrictions

- 2026-06-26 to 2026-07-02: family meals no spicy, light oil and salt, because dad is recovering from surgery.
- 2026-06-25 onward: baby avoids tomato, vinegar, sour, scratchy, or hard foods during mouth ulcer.

## Priority Inventory

- Short shelf life: 秋葵, 芦笋, 彩椒/甜椒, 油麦菜, 金针菇, 娃娃菜.
- Use only 1-2 priority green vegetables per day unless explicitly requested.

## Recent Actual Meals

- 2026-06-25: baby had 茄汁鳕鱼. Other family dishes not recorded.
- Planned but not served meals must not count as eaten.

## Rotation Alerts

- Avoid repeating same dish within 7 days.
- Avoid repeating main protein within 2-3 days unless inventory or user request justifies it.
- Avoid repeating main vegetable within 2 days unless it is short shelf life.
- Avoid repeating heavy flavor tags within 3-5 days.

## Candidate Dishes To Prefer

- Use trusted or acceptable dish memory before inventing new ingredient combinations.
- If inventory lacks a key ingredient for a real dish, list it as a small shopping suggestion instead of forcing a mashup.

## Hard No

- Do not count baby dedicated dishes as adult 2 meat + 1 vegetarian structure.
- Do not use skipped or shifted plans as actual eaten meals.
- Do not produce strange combinations only because ingredients are in the fridge.
```

An optional JSON equivalent can be added later if code needs it:

- `data/meal-plan/recommendation-context.json`

## Rotation Rules

Rotation is not a single "recently used" flag. It must be tracked by dimension.

Initial defaults:

```json
{
  "same_dish_cooldown_days": 7,
  "main_protein_cooldown_days": 3,
  "main_vegetable_cooldown_days": 2,
  "heavy_flavor_cooldown_days": 5,
  "egg_max_per_7_days": 3,
  "shiitake_max_per_7_days": 2,
  "baby_fish_min_per_7_days": 1,
  "baby_shrimp_min_per_7_days": 1,
  "short_life_inventory_can_override": true,
  "short_life_daily_green_vegetable_limit": 2
}
```

Interpretation:

- **Same dish**: avoid repeating the exact dish name within 7 days.
- **Main protein**: avoid repeating chicken, pork, beef, lamb, fish, or shrimp over the last 2-3 days.
- **Main vegetable**: avoid repeating the central vegetable over the last 2 days.
- **Heavy flavor**: avoid repeating strong flavor profiles like black pepper, teriyaki, bean paste, tomato sweet-sour, hot pot base, or heavy sauce within 3-5 days.
- **Baby fish/shrimp**: managed as weekly minimum goals, not repetition bans.
- **Basic light sides and soups**: can have shorter practical cooldowns because they support the meal rather than define it.

These defaults are parameters. They should be easy to edit after real use shows better values.

## Recommendation Flow

1. User updates the human-facing Markdown record.
2. A local script or manual data update appends structured facts to `events.jsonl`.
3. A rebuild step updates `snapshot.json` from trusted events and selected Markdown sources.
4. The rebuild step updates derived dish fields such as `last_served_date`.
5. The context generator writes `recommendation-context.md`.
6. AI reads the generated context plus stable rule docs only when needed.
7. AI generates a meal plan.
8. A rule check reports likely issues before the plan is accepted.

## Rule Check

The first implementation should check for obvious failures:

- Adult family meal has 2 meat or mixed dishes plus 1 vegetarian dish.
- Baby dedicated dish is not counted as an adult dish.
- Active temporary restrictions are not violated.
- Planned-but-not-served dishes are not treated as actual meals.
- Same dish, protein, vegetable, and heavy flavor cooldown alerts are reported.
- Egg and shiitake weekly frequency alerts are reported.
- Baby weekly fish and shrimp goals are reported.
- Generated dish names exist in dish memory or look like normal known home dishes. If not, the check should flag them as possible inventory mashups.

The check does not need to block every exception. It should return warnings with reasons so the user or AI can decide whether an exception is justified.

## Initial Migration

Do not automatically import all historical Markdown into structured truth.

Use a trusted initial snapshot built from:

- `docs/meal-plan/user/fridge-inventory.md`
- `docs/meal-plan/user/preferences-summary.md`
- `docs/meal-plan/ai/rolling-30-days.md`
- key daily files from 2026-06-21 through 2026-06-29

The initial migration should be semi-manual:

- Keep only facts that are clear.
- Mark uncertain inventory as `possibly_unavailable` or `open_questions`.
- Treat actual records as stronger than planned records.
- Treat skipped, shifted, or unexecuted plans as not served.
- Seed dish memory only with dishes that are known, tried, user-mentioned, or clearly acceptable.

## Data Ownership

Human-readable truth:

- Daily Markdown files remain the record users inspect and edit.
- Preference summary remains the readable long-term preference document.
- Fridge inventory remains the readable inventory panel.

Machine-readable state:

- `events.jsonl` is the append-only fact log going forward.
- `snapshot.json` is the current computed state.
- `dish-memory.json` is the lightweight reusable candidate pool.
- `recommendation-context.md` is generated and should not be hand-edited except for debugging.

## Implementation Defaults

- The first snapshot should be hand-authored from current trusted docs. Do not build a broad Markdown parser in v1.
- Rule checks should run as a standalone CLI first. Feishu command integration comes after the data layer and checks are useful locally.
- Dish memory should include a small manual alias map in v1 for high-impact terms such as `西红柿` and `番茄`, but not a comprehensive food taxonomy.

## Success Criteria

The design is successful if recommendations:

- Prefer real, repeatable home dishes over inventory mashups.
- Use short shelf life ingredients without forcing all of them into every meal.
- Correctly distinguish actual meals from skipped or shifted plans.
- Respect temporary restrictions without turning one-off dish comments into permanent bans.
- Explain rotation exceptions clearly when inventory freshness requires them.
- Require AI to read a concise generated context instead of the full meal-plan history.
