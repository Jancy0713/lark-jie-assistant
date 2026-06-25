# Meal Plan Data Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the v1 local meal-plan data layer so recommendation context comes from structured state instead of long Markdown history.

**Architecture:** Keep Markdown as the human-facing record and add `data/meal-plan` as the machine-facing state. Implement small Node.js modules for data IO, rotation alerts, context generation, and rule checks, exposed through standalone scripts before any Feishu command integration.

**Tech Stack:** Node.js CommonJS, built-in `fs`/`path`/`assert`, JSON/JSONL files, existing npm script style.

---

## File Structure

- Create `lib/meal-plan/data.js`: constants, default rotation rules, JSON/JSONL read/write helpers, snapshot/dish memory validation helpers.
- Create `lib/meal-plan/rotation.js`: pure functions for date windows and rotation alerts.
- Create `lib/meal-plan/context.js`: convert snapshot + dish memory into `recommendation-context.md`.
- Create `lib/meal-plan/rule-check.js`: pure rule checks for generated meal-plan JSON.
- Create `scripts/meal-plan-context.js`: rebuild/write recommendation context from current structured files.
- Create `scripts/meal-plan-check.js`: check a generated plan JSON file against structured state.
- Create `scripts/test-meal-plan-data.js`: smoke tests for data IO, rotation, context generation, and rule checks.
- Create `data/meal-plan/events.jsonl`: initial trusted event lines.
- Create `data/meal-plan/snapshot.json`: hand-authored v1 trusted state.
- Create `data/meal-plan/dish-memory.json`: hand-authored lightweight dish memory.
- Modify `data/meal-plan/README.md`: document new machine-readable files.
- Modify `package.json`: add `meal-plan:context`, `meal-plan:check`, and `test:meal-plan`.

## Task 1: Data IO Module And Test Harness

**Files:**
- Create: `lib/meal-plan/data.js`
- Create: `scripts/test-meal-plan-data.js`
- Modify: `package.json`

- [ ] **Step 1: Write failing tests for data IO defaults**

Create `scripts/test-meal-plan-data.js` with this initial test content:

```js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  DEFAULT_ROTATION_RULES,
  createEmptySnapshot,
  normalizeDishName,
  validateSnapshot,
  validateDishMemory,
} = require('../lib/meal-plan/data');

function main() {
  assert.equal(DEFAULT_ROTATION_RULES.same_dish_cooldown_days, 7);
  assert.equal(DEFAULT_ROTATION_RULES.main_protein_cooldown_days, 3);
  assert.equal(DEFAULT_ROTATION_RULES.main_vegetable_cooldown_days, 2);
  assert.equal(DEFAULT_ROTATION_RULES.heavy_flavor_cooldown_days, 5);

  const snapshot = createEmptySnapshot('2026-06-25');
  assert.equal(snapshot.schema_version, 'meal_snapshot.v1');
  assert.equal(snapshot.as_of_date, '2026-06-25');
  assert.deepEqual(snapshot.rotation_rules, DEFAULT_ROTATION_RULES);
  assert.doesNotThrow(() => validateSnapshot(snapshot));

  assert.equal(normalizeDishName(' 西红柿炒蛋 '), '番茄炒蛋');
  assert.equal(normalizeDishName('番茄炒蛋'), '番茄炒蛋');

  assert.doesNotThrow(() =>
    validateDishMemory({
      schema_version: 'dish_memory.v1',
      updated_at: '2026-06-25T22:00:00.000+08:00',
      aliases: { 西红柿: '番茄' },
      dishes: [
        {
          name: '蒜蓉油麦菜',
          category: 'acceptable',
          meal_roles: ['vegetarian'],
          main_proteins: [],
          main_vegetables: ['油麦菜'],
          flavor_tags: ['garlic', 'light_savory'],
          method_tags: ['stir_fry'],
          liked_by: ['family'],
          warnings: [],
          suitable_for_baby: true,
          mom_suitability: 'ok',
          last_served_date: '2026-06-28',
          repeat_after_days: 7,
          notes: '熟蒜蓉少量，不放辣'
        }
      ]
    })
  );

  const repoRoot = path.resolve(__dirname, '..');
  assert.ok(fs.existsSync(path.join(repoRoot, 'data', 'meal-plan', 'README.md')));

  console.log('MEAL_PLAN_DATA_TEST_OK');
}

main();
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
node scripts/test-meal-plan-data.js
```

Expected: FAIL with `Cannot find module '../lib/meal-plan/data'`.

- [ ] **Step 3: Implement data IO module**

Create `lib/meal-plan/data.js`:

```js
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const MEAL_PLAN_DATA_DIR = path.join(ROOT_DIR, 'data', 'meal-plan');
const EVENTS_FILE = path.join(MEAL_PLAN_DATA_DIR, 'events.jsonl');
const SNAPSHOT_FILE = path.join(MEAL_PLAN_DATA_DIR, 'snapshot.json');
const DISH_MEMORY_FILE = path.join(MEAL_PLAN_DATA_DIR, 'dish-memory.json');
const RECOMMENDATION_CONTEXT_FILE = path.join(
  MEAL_PLAN_DATA_DIR,
  'recommendation-context.md'
);

const DEFAULT_ROTATION_RULES = Object.freeze({
  same_dish_cooldown_days: 7,
  main_protein_cooldown_days: 3,
  main_vegetable_cooldown_days: 2,
  heavy_flavor_cooldown_days: 5,
  egg_max_per_7_days: 3,
  shiitake_max_per_7_days: 2,
  baby_fish_min_per_7_days: 1,
  baby_shrimp_min_per_7_days: 1,
  short_life_inventory_can_override: true,
  short_life_daily_green_vegetable_limit: 2,
});

const DEFAULT_ALIASES = Object.freeze({
  西红柿: '番茄',
  番茄: '番茄',
});

function ensureMealPlanDataDir() {
  fs.mkdirSync(MEAL_PLAN_DATA_DIR, { recursive: true });
}

function readJsonFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJsonFile(filePath, value) {
  ensureMealPlanDataDir();
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readJsonLines(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function appendJsonLine(filePath, value) {
  ensureMealPlanDataDir();
  fs.appendFileSync(filePath, `${JSON.stringify(value)}\n`, 'utf8');
}

function createEmptySnapshot(asOfDate) {
  const now = new Date().toISOString();
  return {
    schema_version: 'meal_snapshot.v1',
    updated_at: now,
    as_of_date: asOfDate,
    inventory: {
      priority: [],
      refrigerated: [],
      frozen: [],
      pantry: [],
      sauces: [],
      possibly_unavailable: [],
    },
    recent_served: {
      dishes: [],
      proteins: [],
      vegetables: [],
      flavors: [],
    },
    weekly_goals: {
      baby_fish_served_dates: [],
      baby_shrimp_served_dates: [],
      egg_served_dates: [],
      shiitake_served_dates: [],
    },
    temporary_restrictions: [],
    rotation_rules: { ...DEFAULT_ROTATION_RULES },
    open_questions: [],
  };
}

function normalizeDishName(name, aliases = DEFAULT_ALIASES) {
  let normalized = String(name || '').trim();
  for (const [from, to] of Object.entries(aliases)) {
    normalized = normalized.replaceAll(from, to);
  }
  return normalized;
}

function assertArray(value, fieldName) {
  if (!Array.isArray(value)) {
    throw new Error(`${fieldName} must be an array`);
  }
}

function validateSnapshot(snapshot) {
  if (!snapshot || snapshot.schema_version !== 'meal_snapshot.v1') {
    throw new Error('snapshot.schema_version must be meal_snapshot.v1');
  }
  if (!snapshot.as_of_date) throw new Error('snapshot.as_of_date is required');
  assertArray(snapshot.inventory.priority, 'snapshot.inventory.priority');
  assertArray(snapshot.recent_served.dishes, 'snapshot.recent_served.dishes');
  assertArray(snapshot.temporary_restrictions, 'snapshot.temporary_restrictions');
  if (!snapshot.rotation_rules) throw new Error('snapshot.rotation_rules is required');
  return snapshot;
}

function validateDishMemory(memory) {
  if (!memory || memory.schema_version !== 'dish_memory.v1') {
    throw new Error('dishMemory.schema_version must be dish_memory.v1');
  }
  assertArray(memory.dishes, 'dishMemory.dishes');
  for (const dish of memory.dishes) {
    if (!dish.name) throw new Error('dish.name is required');
    assertArray(dish.meal_roles, `dish ${dish.name}.meal_roles`);
    assertArray(dish.main_proteins, `dish ${dish.name}.main_proteins`);
    assertArray(dish.main_vegetables, `dish ${dish.name}.main_vegetables`);
    assertArray(dish.flavor_tags, `dish ${dish.name}.flavor_tags`);
  }
  return memory;
}

function readSnapshot() {
  return validateSnapshot(readJsonFile(SNAPSHOT_FILE, createEmptySnapshot('')));
}

function writeSnapshot(snapshot) {
  validateSnapshot(snapshot);
  writeJsonFile(SNAPSHOT_FILE, snapshot);
}

function readDishMemory() {
  return validateDishMemory(
    readJsonFile(DISH_MEMORY_FILE, {
      schema_version: 'dish_memory.v1',
      updated_at: new Date().toISOString(),
      aliases: { ...DEFAULT_ALIASES },
      dishes: [],
    })
  );
}

function writeDishMemory(memory) {
  validateDishMemory(memory);
  writeJsonFile(DISH_MEMORY_FILE, memory);
}

function readMealEvents() {
  return readJsonLines(EVENTS_FILE);
}

function appendMealEvent(event) {
  appendJsonLine(EVENTS_FILE, event);
}

module.exports = {
  ROOT_DIR,
  MEAL_PLAN_DATA_DIR,
  EVENTS_FILE,
  SNAPSHOT_FILE,
  DISH_MEMORY_FILE,
  RECOMMENDATION_CONTEXT_FILE,
  DEFAULT_ROTATION_RULES,
  DEFAULT_ALIASES,
  ensureMealPlanDataDir,
  readJsonFile,
  writeJsonFile,
  readJsonLines,
  appendJsonLine,
  createEmptySnapshot,
  normalizeDishName,
  validateSnapshot,
  validateDishMemory,
  readSnapshot,
  writeSnapshot,
  readDishMemory,
  writeDishMemory,
  readMealEvents,
  appendMealEvent,
};
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```bash
node scripts/test-meal-plan-data.js
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

- [ ] **Step 5: Add npm test script**

Modify `package.json` scripts:

```json
"test:meal-plan": "node scripts/test-meal-plan-data.js"
```

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

- [ ] **Step 6: Commit**

Run:

```bash
git add package.json lib/meal-plan/data.js scripts/test-meal-plan-data.js
git commit -m "feat: add meal plan data helpers"
```

## Task 2: Seed Trusted Initial Meal Plan Data

**Files:**
- Create: `data/meal-plan/events.jsonl`
- Create: `data/meal-plan/snapshot.json`
- Create: `data/meal-plan/dish-memory.json`
- Modify: `scripts/test-meal-plan-data.js`
- Modify: `data/meal-plan/README.md`

- [ ] **Step 1: Extend test for seeded files**

Append these assertions before `console.log('MEAL_PLAN_DATA_TEST_OK');` in `scripts/test-meal-plan-data.js`:

```js
  const { readSnapshot, readDishMemory, readMealEvents } = require('../lib/meal-plan/data');
  const seededSnapshot = readSnapshot();
  assert.equal(seededSnapshot.schema_version, 'meal_snapshot.v1');
  assert.equal(seededSnapshot.as_of_date, '2026-06-25');
  assert.ok(
    seededSnapshot.temporary_restrictions.some((item) => item.rule === 'no_spicy'),
    'snapshot should include dad recovery no-spicy restriction'
  );
  assert.ok(
    seededSnapshot.temporary_restrictions.some(
      (item) => item.rule === 'avoid_sour_and_scratchy_food'
    ),
    'snapshot should include baby mouth ulcer restriction'
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(seededSnapshot, 'paused_dishes'),
    false,
    'snapshot must not contain paused_dishes'
  );

  const dishMemory = readDishMemory();
  assert.ok(dishMemory.dishes.some((dish) => dish.name === '普宁豆酱炒番薯叶'));
  assert.ok(dishMemory.dishes.some((dish) => dish.name === '蒜蓉油麦菜'));

  const events = readMealEvents();
  assert.ok(events.some((event) => event.type === 'actual'));
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:meal-plan
```

Expected: FAIL because `snapshot.as_of_date` is empty or seed files do not exist.

- [ ] **Step 3: Create initial snapshot**

Create `data/meal-plan/snapshot.json`:

```json
{
  "schema_version": "meal_snapshot.v1",
  "updated_at": "2026-06-25T22:00:00.000+08:00",
  "as_of_date": "2026-06-25",
  "inventory": {
    "priority": [
      { "name": "娃娃菜", "storage": "冷藏", "shelf_life": "short", "status": "有", "purchase_date": "2026-06-20", "notes": "当前只认 2026-06-20 新买批次" },
      { "name": "秋葵", "storage": "冷藏", "shelf_life": "short", "status": "有", "purchase_date": "2026-06-17", "notes": "相对多，可优先消耗" },
      { "name": "芦笋", "storage": "冷藏", "shelf_life": "short", "status": "有", "purchase_date": "2026-06-17", "notes": "每天只消耗 1-2 种库存青菜" },
      { "name": "彩椒/甜椒", "storage": "冷藏", "shelf_life": "short", "status": "有", "purchase_date": "2026-06-17", "notes": "每天只消耗 1-2 种库存青菜" },
      { "name": "油麦菜", "storage": "冷藏", "shelf_life": "short", "status": "有", "purchase_date": "2026-06-25确认", "notes": "重新确认有库存" },
      { "name": "金针菇", "storage": "冷藏", "shelf_life": "short", "status": "剩约一半", "purchase_date": "2026-06-21", "notes": "尽快吃" }
    ],
    "refrigerated": [
      { "name": "土豆", "shelf_life": "medium", "status": "有", "notes": "冷藏保存，避免发芽" },
      { "name": "胡萝卜", "shelf_life": "medium", "status": "剩约一半", "purchase_date": "2026-06-21", "notes": "可做配菜/宝宝菜" },
      { "name": "鸡蛋（宝宝）", "shelf_life": "medium", "status": "有", "purchase_date": "2026-06-07", "notes": "宝宝用蛋要全熟" },
      { "name": "鸡蛋（大人）", "shelf_life": "medium", "status": "有", "purchase_date": "2026-06-17", "notes": "常备用蛋，不每天安排" }
    ],
    "frozen": [
      { "name": "牛肉上脑卷", "status": "有", "purchase_date": "2026-06-17", "notes": "宝宝吃牛肉需剪碎或炖软" },
      { "name": "羊肉卷", "status": "有", "purchase_date": "2026-06-20", "notes": "和牛肉卷注意轮换" },
      { "name": "阿根廷红虾", "status": "有", "notes": "宝宝专用，每周至少 1 次虾" },
      { "name": "阿拉斯加狭鳕鱼颈背肉", "status": "有", "notes": "宝宝专用，每周至少 1 次鱼" },
      { "name": "大虾仁", "status": "有", "notes": "家庭餐可用，海鲜类妈妈适量" }
    ],
    "pantry": [
      { "name": "干腐竹", "status": "有", "notes": "豆制品，妈妈适量" },
      { "name": "干牛肝菌", "status": "有", "notes": "菌菇低频" }
    ],
    "sauces": [
      { "name": "牛肉饭汁", "status": "有", "purchase_date": "2026-06-25", "notes": "偏甜咸，控量；爸爸术后一周和宝宝餐不优先用" },
      { "name": "烧鸟汁", "status": "有", "purchase_date": "2026-06-25", "notes": "偏甜咸，控量" },
      { "name": "烤鳗鱼汁", "status": "有", "purchase_date": "2026-06-25", "notes": "偏甜咸，控量" },
      { "name": "普宁豆酱", "status": "有", "notes": "偏咸，少量使用" },
      { "name": "豆豉", "status": "有", "notes": "偏咸，少量使用" }
    ],
    "possibly_unavailable": [
      { "name": "鲜豌豆", "notes": "2026-06-12 购入，如仍有需优先确认" },
      { "name": "羊肚菌", "notes": "不确定是否还有" }
    ]
  },
  "recent_served": {
    "dishes": [
      { "date": "2026-06-25", "name": "茄汁鳕鱼", "meal_role": "baby_dedicated", "status": "served" },
      { "date": "2026-06-21", "name": "上脑卷万物", "meal_role": "adult", "status": "served" },
      { "date": "2026-06-21", "name": "娃娃菜梗玉米牛肉焖饭", "meal_role": "adult", "status": "served" }
    ],
    "proteins": [
      { "date": "2026-06-25", "value": "fish", "source": "baby_dedicated" },
      { "date": "2026-06-21", "value": "beef", "source": "adult" }
    ],
    "vegetables": [
      { "date": "2026-06-25", "value": "tomato", "source": "baby_dedicated" },
      { "date": "2026-06-21", "value": "金针菇", "source": "adult" },
      { "date": "2026-06-21", "value": "娃娃菜", "source": "adult" }
    ],
    "flavors": [
      { "date": "2026-06-25", "value": "tomato_sweet_sour", "source": "baby_dedicated" },
      { "date": "2026-06-21", "value": "light_savory", "source": "adult" }
    ]
  },
  "weekly_goals": {
    "baby_fish_served_dates": ["2026-06-25"],
    "baby_shrimp_served_dates": [],
    "egg_served_dates": [],
    "shiitake_served_dates": []
  },
  "temporary_restrictions": [
    {
      "subject": "family",
      "start_date": "2026-06-26",
      "end_date": "2026-07-02",
      "rule": "no_spicy",
      "reason": "爸爸术后恢复，家庭餐一周不做辣，整体少油少盐、清淡易消化"
    },
    {
      "subject": "baby",
      "start_date": "2026-06-25",
      "end_date": null,
      "rule": "avoid_sour_and_scratchy_food",
      "reason": "宝宝口腔溃疡，短期不安排番茄、醋味、过酸和刮嘴食物"
    }
  ],
  "rotation_rules": {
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
  },
  "open_questions": [
    "鲜豌豆是否仍有",
    "羊肚菌是否仍有",
    "每天短保青菜只消耗 1-2 种，避免全部排列组合"
  ]
}
```

- [ ] **Step 4: Create initial dish memory**

Create `data/meal-plan/dish-memory.json`:

```json
{
  "schema_version": "dish_memory.v1",
  "updated_at": "2026-06-25T22:00:00.000+08:00",
  "aliases": {
    "西红柿": "番茄",
    "番茄": "番茄"
  },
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
    },
    {
      "name": "蒜蓉油麦菜",
      "category": "acceptable",
      "meal_roles": ["vegetarian"],
      "main_proteins": [],
      "main_vegetables": ["油麦菜"],
      "flavor_tags": ["garlic", "light_savory"],
      "method_tags": ["stir_fry"],
      "liked_by": ["family"],
      "warnings": ["熟蒜蓉少量，不放豆豉不放辣"],
      "suitable_for_baby": true,
      "mom_suitability": "ok",
      "last_served_date": "2026-06-28",
      "repeat_after_days": 7,
      "notes": "清淡素菜，可作为库存消耗型配菜"
    },
    {
      "name": "上汤娃娃菜",
      "category": "acceptable",
      "meal_roles": ["vegetarian"],
      "main_proteins": ["egg"],
      "main_vegetables": ["娃娃菜"],
      "flavor_tags": ["savory_soup"],
      "method_tags": ["simmer"],
      "liked_by": ["family"],
      "warnings": ["咸鸭蛋要用熟咸鸭蛋，生咸鸭蛋版本一般"],
      "suitable_for_baby": false,
      "mom_suitability": "limit",
      "last_served_date": "2026-06-14",
      "repeat_after_days": 7,
      "notes": "可再试，但注意盐分"
    },
    {
      "name": "芦笋口蘑虾仁",
      "category": "experimental",
      "meal_roles": ["mixed"],
      "main_proteins": ["shrimp"],
      "main_vegetables": ["芦笋", "口蘑"],
      "flavor_tags": ["light_savory"],
      "method_tags": ["stir_fry"],
      "liked_by": [],
      "warnings": ["虾仁全熟，宝宝从加黑椒前分清淡版"],
      "suitable_for_baby": true,
      "mom_suitability": "limit",
      "last_served_date": null,
      "repeat_after_days": 7,
      "notes": "用户指定过的菜，计划未执行时不计入实际吃过"
    }
  ]
}
```

- [ ] **Step 5: Create initial event log**

Create `data/meal-plan/events.jsonl` with these JSONL lines:

```jsonl
{"id":"meal_evt_2026-06-21_actual_001","schema_version":"meal_event.v1","created_at":"2026-06-21T13:00:00.000+08:00","date_key":"2026-06-21","type":"actual","source":{"kind":"markdown","path":"docs/meal-plan/user/plans/2026-06/2026-06-21.md"},"dishes":[{"name":"上脑卷万物","meal_role":"adult","status":"served","main_proteins":["beef"],"main_vegetables":["金针菇","香菜","彩椒","娃娃菜","芦笋"],"flavor_tags":["light_savory"],"notes":"大人吃着还行；宝宝一般，可能牛肉嚼不烂"},{"name":"娃娃菜梗玉米牛肉焖饭","meal_role":"adult","status":"served","main_proteins":["beef"],"main_vegetables":["娃娃菜","玉米","胡萝卜"],"flavor_tags":["light_savory"],"notes":"宝宝牛肉需剪碎、炖软或换更嫩做法"}],"inventory_delta":{"consumed":["牛肉上脑卷一部分","娃娃菜一部分","芦笋一部分","彩椒一部分","玉米粒一部分"],"added":["香菜","金针菇","胡萝卜"],"confirmed_available":["胡萝卜剩约一半","金针菇剩约一半","香菜剩约一半"],"possibly_finished":[],"priority_next":["金针菇"]},"feedback":[{"subject":"baby","score":3,"notes":"宝宝吃得一般，可能牛肉嚼不烂"}],"temporary_restrictions":[],"notes":""}
{"id":"meal_evt_2026-06-25_actual_001","schema_version":"meal_event.v1","created_at":"2026-06-25T21:00:00.000+08:00","date_key":"2026-06-25","type":"actual","source":{"kind":"markdown","path":"docs/meal-plan/user/plans/2026-06/2026-06-25.md"},"dishes":[{"name":"茄汁鳕鱼","meal_role":"baby_dedicated","status":"served","main_proteins":["fish"],"main_vegetables":["tomato"],"flavor_tags":["tomato_sweet_sour"],"notes":"宝宝实际吃了；其他家庭餐未记录"}],"inventory_delta":{"consumed":[],"added":["牛肉饭汁","烧鸟汁","烤鳗鱼汁"],"confirmed_available":["秋葵","芦笋","甜椒","油麦菜"],"possibly_finished":[],"priority_next":["秋葵","芦笋","甜椒","油麦菜","金针菇","娃娃菜"]},"feedback":[],"temporary_restrictions":[{"subject":"family","start_date":"2026-06-26","end_date":"2026-07-02","rule":"no_spicy","reason":"爸爸术后恢复"},{"subject":"baby","start_date":"2026-06-25","end_date":null,"rule":"avoid_sour_and_scratchy_food","reason":"宝宝口腔溃疡"}],"notes":"其他只是随便做了点，用户明确不用记录"}
```

- [ ] **Step 6: Update data README**

Update `data/meal-plan/README.md` so it states these files are now active:

```md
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
```

- [ ] **Step 7: Run test to verify it passes**

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

- [ ] **Step 8: Commit**

Run:

```bash
git add data/meal-plan/events.jsonl data/meal-plan/snapshot.json data/meal-plan/dish-memory.json data/meal-plan/README.md scripts/test-meal-plan-data.js
git commit -m "feat: seed meal plan structured state"
```

## Task 3: Rotation Alert Engine

**Files:**
- Create: `lib/meal-plan/rotation.js`
- Modify: `scripts/test-meal-plan-data.js`

- [ ] **Step 1: Add failing rotation tests**

Add this block to `scripts/test-meal-plan-data.js` before the final log:

```js
  const { collectRotationAlerts } = require('../lib/meal-plan/rotation');
  const rotationAlerts = collectRotationAlerts({
    targetDate: '2026-06-26',
    snapshot: {
      ...seededSnapshot,
      recent_served: {
        dishes: [
          { date: '2026-06-25', name: '茄汁鳕鱼', meal_role: 'baby_dedicated', status: 'served' }
        ],
        proteins: [{ date: '2026-06-25', value: 'fish', source: 'baby_dedicated' }],
        vegetables: [{ date: '2026-06-25', value: 'tomato', source: 'baby_dedicated' }],
        flavors: [{ date: '2026-06-25', value: 'tomato_sweet_sour', source: 'baby_dedicated' }]
      }
    },
    plannedDishes: [
      {
        name: '茄汁鳕鱼',
        main_proteins: ['fish'],
        main_vegetables: ['tomato'],
        flavor_tags: ['tomato_sweet_sour']
      }
    ]
  });
  assert.ok(rotationAlerts.some((alert) => alert.kind === 'same_dish'));
  assert.ok(rotationAlerts.some((alert) => alert.kind === 'main_protein'));
  assert.ok(rotationAlerts.some((alert) => alert.kind === 'main_vegetable'));
  assert.ok(rotationAlerts.some((alert) => alert.kind === 'heavy_flavor'));
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:meal-plan
```

Expected: FAIL with `Cannot find module '../lib/meal-plan/rotation'`.

- [ ] **Step 3: Implement rotation engine**

Create `lib/meal-plan/rotation.js`:

```js
const { DEFAULT_ROTATION_RULES, normalizeDishName } = require('./data');

function daysBetween(dateA, dateB) {
  const left = Date.parse(`${dateA}T00:00:00+08:00`);
  const right = Date.parse(`${dateB}T00:00:00+08:00`);
  return Math.round((left - right) / (24 * 60 * 60 * 1000));
}

function isWithinCooldown(targetDate, servedDate, cooldownDays) {
  const diff = daysBetween(targetDate, servedDate);
  return diff >= 0 && diff < cooldownDays;
}

function collectRotationAlerts({ targetDate, snapshot, plannedDishes }) {
  const rules = {
    ...DEFAULT_ROTATION_RULES,
    ...(snapshot.rotation_rules || {}),
  };
  const alerts = [];
  const dishes = Array.isArray(plannedDishes) ? plannedDishes : [];
  const recent = snapshot.recent_served || {};

  for (const planned of dishes) {
    const plannedName = normalizeDishName(planned.name);
    for (const served of recent.dishes || []) {
      if (
        served.status === 'served' &&
        normalizeDishName(served.name) === plannedName &&
        isWithinCooldown(targetDate, served.date, rules.same_dish_cooldown_days)
      ) {
        alerts.push({
          kind: 'same_dish',
          severity: 'warn',
          dish: planned.name,
          recent_date: served.date,
          message: `${planned.name} appeared on ${served.date}; same dish cooldown is ${rules.same_dish_cooldown_days} days.`,
        });
      }
    }

    collectDimensionAlerts({
      alerts,
      kind: 'main_protein',
      targetDate,
      values: planned.main_proteins || [],
      recentValues: recent.proteins || [],
      cooldownDays: rules.main_protein_cooldown_days,
    });

    collectDimensionAlerts({
      alerts,
      kind: 'main_vegetable',
      targetDate,
      values: planned.main_vegetables || [],
      recentValues: recent.vegetables || [],
      cooldownDays: rules.main_vegetable_cooldown_days,
    });

    collectDimensionAlerts({
      alerts,
      kind: 'heavy_flavor',
      targetDate,
      values: planned.flavor_tags || [],
      recentValues: recent.flavors || [],
      cooldownDays: rules.heavy_flavor_cooldown_days,
    });
  }

  return alerts;
}

function collectDimensionAlerts({ alerts, kind, targetDate, values, recentValues, cooldownDays }) {
  const normalizedValues = new Set(values.map((value) => normalizeDishName(value)));
  for (const recent of recentValues) {
    if (!normalizedValues.has(normalizeDishName(recent.value))) continue;
    if (!isWithinCooldown(targetDate, recent.date, cooldownDays)) continue;
    alerts.push({
      kind,
      severity: 'warn',
      value: recent.value,
      recent_date: recent.date,
      message: `${kind} ${recent.value} appeared on ${recent.date}; cooldown is ${cooldownDays} days.`,
    });
  }
}

module.exports = {
  daysBetween,
  isWithinCooldown,
  collectRotationAlerts,
};
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

- [ ] **Step 5: Commit**

Run:

```bash
git add lib/meal-plan/rotation.js scripts/test-meal-plan-data.js
git commit -m "feat: add meal plan rotation alerts"
```

## Task 4: Recommendation Context Generator

**Files:**
- Create: `lib/meal-plan/context.js`
- Create: `scripts/meal-plan-context.js`
- Modify: `scripts/test-meal-plan-data.js`
- Modify: `package.json`

- [ ] **Step 1: Add failing context generation test**

Add this block to `scripts/test-meal-plan-data.js` before the final log:

```js
  const { buildRecommendationContext } = require('../lib/meal-plan/context');
  const context = buildRecommendationContext({
    targetDate: '2026-06-26',
    snapshot: seededSnapshot,
    dishMemory,
  });
  assert.ok(context.includes('# Meal Recommendation Context'));
  assert.ok(context.includes('Date target: 2026-06-26'));
  assert.ok(context.includes('Active Temporary Restrictions'));
  assert.ok(context.includes('爸爸术后恢复'));
  assert.ok(context.includes('Priority Inventory'));
  assert.ok(context.includes('Candidate Dishes To Prefer'));
  assert.ok(context.includes('普宁豆酱炒番薯叶'));
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:meal-plan
```

Expected: FAIL with `Cannot find module '../lib/meal-plan/context'`.

- [ ] **Step 3: Implement context module**

Create `lib/meal-plan/context.js`:

```js
function buildRecommendationContext({ targetDate, snapshot, dishMemory }) {
  const lines = [];
  lines.push('# Meal Recommendation Context');
  lines.push('');
  lines.push(`Date target: ${targetDate}`);
  lines.push('');
  lines.push('## Active Temporary Restrictions');
  lines.push('');
  for (const item of snapshot.temporary_restrictions || []) {
    const end = item.end_date || 'until updated';
    lines.push(`- ${item.start_date} to ${end}: ${item.reason}`);
  }
  if ((snapshot.temporary_restrictions || []).length === 0) {
    lines.push('- None recorded.');
  }
  lines.push('');
  lines.push('## Priority Inventory');
  lines.push('');
  for (const item of snapshot.inventory.priority || []) {
    const note = item.notes ? `; ${item.notes}` : '';
    lines.push(`- ${item.name}: ${item.status || 'available'}${note}`);
  }
  lines.push('- Use only 1-2 priority green vegetables per day unless explicitly requested.');
  lines.push('');
  lines.push('## Recent Actual Meals');
  lines.push('');
  for (const dish of snapshot.recent_served.dishes || []) {
    lines.push(`- ${dish.date}: ${dish.name} (${dish.meal_role}, ${dish.status}).`);
  }
  lines.push('- Planned but not served meals must not count as eaten.');
  lines.push('');
  lines.push('## Rotation Alerts');
  lines.push('');
  const rules = snapshot.rotation_rules || {};
  lines.push(`- Avoid repeating same dish within ${rules.same_dish_cooldown_days} days.`);
  lines.push(`- Avoid repeating main protein within ${rules.main_protein_cooldown_days} days unless justified.`);
  lines.push(`- Avoid repeating main vegetable within ${rules.main_vegetable_cooldown_days} days unless short shelf life requires it.`);
  lines.push(`- Avoid repeating heavy flavor tags within ${rules.heavy_flavor_cooldown_days} days.`);
  lines.push('');
  lines.push('## Candidate Dishes To Prefer');
  lines.push('');
  for (const dish of (dishMemory.dishes || []).filter((item) => ['trusted', 'acceptable'].includes(item.category))) {
    lines.push(`- ${dish.name}: ${dish.category}; ${dish.notes || ''}`);
  }
  lines.push('- Use trusted or acceptable dish memory before inventing new ingredient combinations.');
  lines.push('- If inventory lacks a key ingredient for a real dish, list it as a small shopping suggestion instead of forcing a mashup.');
  lines.push('');
  lines.push('## Open Questions');
  lines.push('');
  for (const question of snapshot.open_questions || []) {
    lines.push(`- ${question}`);
  }
  lines.push('');
  lines.push('## Hard No');
  lines.push('');
  lines.push('- Do not count baby dedicated dishes as adult 2 meat + 1 vegetarian structure.');
  lines.push('- Do not use skipped or shifted plans as actual eaten meals.');
  lines.push('- Do not produce strange combinations only because ingredients are in the fridge.');
  lines.push('');
  return lines.join('\n');
}

module.exports = {
  buildRecommendationContext,
};
```

- [ ] **Step 4: Implement CLI script**

Create `scripts/meal-plan-context.js`:

```js
const fs = require('node:fs');
const {
  RECOMMENDATION_CONTEXT_FILE,
  readSnapshot,
  readDishMemory,
  ensureMealPlanDataDir,
} = require('../lib/meal-plan/data');
const { buildRecommendationContext } = require('../lib/meal-plan/context');

function parseArgs(argv) {
  const args = { targetDate: '' };
  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--date') {
      args.targetDate = argv[index + 1] || '';
      index += 1;
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const snapshot = readSnapshot();
  const dishMemory = readDishMemory();
  const targetDate = args.targetDate || snapshot.as_of_date;
  const context = buildRecommendationContext({ targetDate, snapshot, dishMemory });
  ensureMealPlanDataDir();
  fs.writeFileSync(RECOMMENDATION_CONTEXT_FILE, context, 'utf8');
  console.log(`WROTE ${RECOMMENDATION_CONTEXT_FILE}`);
}

main();
```

- [ ] **Step 5: Add npm context script**

Modify `package.json` scripts:

```json
"meal-plan:context": "node scripts/meal-plan-context.js"
```

- [ ] **Step 6: Run tests and generate context**

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

Run:

```bash
npm run meal-plan:context -- --date 2026-06-26
```

Expected: prints `WROTE .../data/meal-plan/recommendation-context.md`.

- [ ] **Step 7: Verify context file**

Run:

```bash
sed -n '1,180p' data/meal-plan/recommendation-context.md
```

Expected: output includes `Meal Recommendation Context`, active restrictions, priority inventory, recent actual meals, rotation alerts, and candidate dishes.

- [ ] **Step 8: Commit**

Run:

```bash
git add package.json lib/meal-plan/context.js scripts/meal-plan-context.js scripts/test-meal-plan-data.js data/meal-plan/recommendation-context.md
git commit -m "feat: generate meal recommendation context"
```

## Task 5: Rule Check Engine And CLI

**Files:**
- Create: `lib/meal-plan/rule-check.js`
- Create: `scripts/meal-plan-check.js`
- Modify: `scripts/test-meal-plan-data.js`
- Modify: `package.json`

- [ ] **Step 1: Add failing rule-check tests**

Add this block to `scripts/test-meal-plan-data.js` before the final log:

```js
  const { checkMealPlan } = require('../lib/meal-plan/rule-check');
  const checkResult = checkMealPlan({
    targetDate: '2026-06-26',
    snapshot: seededSnapshot,
    dishMemory,
    plan: {
      date_key: '2026-06-26',
      dishes: [
        {
          name: '茄汁鳕鱼',
          meal_role: 'baby_dedicated',
          type: 'baby',
          main_proteins: ['fish'],
          main_vegetables: ['tomato'],
          flavor_tags: ['tomato_sweet_sour']
        },
        {
          name: '随便乱炖',
          meal_role: 'adult',
          type: 'mixed',
          main_proteins: ['beef'],
          main_vegetables: ['秋葵', '芦笋', '油麦菜'],
          flavor_tags: ['heavy_sauce']
        }
      ]
    }
  });
  assert.ok(checkResult.warnings.some((warning) => warning.kind === 'adult_structure'));
  assert.ok(checkResult.warnings.some((warning) => warning.kind === 'temporary_restriction'));
  assert.ok(checkResult.warnings.some((warning) => warning.kind === 'possible_inventory_mashup'));
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:meal-plan
```

Expected: FAIL with `Cannot find module '../lib/meal-plan/rule-check'`.

- [ ] **Step 3: Implement rule-check module**

Create `lib/meal-plan/rule-check.js`:

```js
const { collectRotationAlerts } = require('./rotation');
const { normalizeDishName } = require('./data');

function checkMealPlan({ targetDate, snapshot, dishMemory, plan }) {
  const warnings = [];
  const dishes = Array.isArray(plan.dishes) ? plan.dishes : [];
  const adultDishes = dishes.filter((dish) => dish.meal_role === 'adult');
  const meatOrMixed = adultDishes.filter((dish) => ['meat', 'mixed'].includes(dish.type));
  const vegetarian = adultDishes.filter((dish) => dish.type === 'vegetarian');

  if (meatOrMixed.length !== 2 || vegetarian.length !== 1) {
    warnings.push({
      kind: 'adult_structure',
      severity: 'warn',
      message: `Adult meal should have 2 meat/mixed dishes and 1 vegetarian dish; got ${meatOrMixed.length} meat/mixed and ${vegetarian.length} vegetarian.`,
    });
  }

  collectTemporaryRestrictionWarnings({ warnings, snapshot, dishes });
  collectDishMemoryWarnings({ warnings, dishMemory, dishes });

  for (const alert of collectRotationAlerts({ targetDate, snapshot, plannedDishes: dishes })) {
    warnings.push(alert);
  }

  return {
    ok: warnings.length === 0,
    warnings,
  };
}

function collectTemporaryRestrictionWarnings({ warnings, snapshot, dishes }) {
  const restrictions = snapshot.temporary_restrictions || [];
  const hasBabySourRestriction = restrictions.some(
    (item) => item.subject === 'baby' && item.rule === 'avoid_sour_and_scratchy_food'
  );
  const hasFamilyNoSpicy = restrictions.some(
    (item) => item.subject === 'family' && item.rule === 'no_spicy'
  );

  for (const dish of dishes) {
    const tags = new Set([...(dish.flavor_tags || []), ...(dish.main_vegetables || [])]);
    if (
      hasBabySourRestriction &&
      dish.meal_role === 'baby_dedicated' &&
      (tags.has('tomato_sweet_sour') || tags.has('tomato') || tags.has('番茄'))
    ) {
      warnings.push({
        kind: 'temporary_restriction',
        severity: 'warn',
        dish: dish.name,
        message: `${dish.name} conflicts with baby sour/scratchy food restriction.`,
      });
    }
    if (hasFamilyNoSpicy && Array.from(tags).some((tag) => String(tag).includes('spicy') || String(tag).includes('辣'))) {
      warnings.push({
        kind: 'temporary_restriction',
        severity: 'warn',
        dish: dish.name,
        message: `${dish.name} conflicts with family no-spicy restriction.`,
      });
    }
  }
}

function collectDishMemoryWarnings({ warnings, dishMemory, dishes }) {
  const knownNames = new Set((dishMemory.dishes || []).map((dish) => normalizeDishName(dish.name)));
  for (const dish of dishes) {
    if (dish.meal_role === 'baby_dedicated') continue;
    if (knownNames.has(normalizeDishName(dish.name))) continue;
    if (String(dish.name || '').includes('乱炖') || (dish.main_vegetables || []).length > 2) {
      warnings.push({
        kind: 'possible_inventory_mashup',
        severity: 'warn',
        dish: dish.name,
        message: `${dish.name} is not in dish memory and may be an inventory mashup.`,
      });
    }
  }
}

module.exports = {
  checkMealPlan,
};
```

- [ ] **Step 4: Implement rule-check CLI**

Create `scripts/meal-plan-check.js`:

```js
const fs = require('node:fs');
const path = require('node:path');
const { readSnapshot, readDishMemory } = require('../lib/meal-plan/data');
const { checkMealPlan } = require('../lib/meal-plan/rule-check');

function parseArgs(argv) {
  const args = { file: '', targetDate: '' };
  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--file') {
      args.file = argv[index + 1] || '';
      index += 1;
      continue;
    }
    if (argv[index] === '--date') {
      args.targetDate = argv[index + 1] || '';
      index += 1;
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.file) {
    throw new Error('Usage: node scripts/meal-plan-check.js --file path/to/plan.json --date YYYY-MM-DD');
  }
  const planPath = path.resolve(args.file);
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const snapshot = readSnapshot();
  const dishMemory = readDishMemory();
  const targetDate = args.targetDate || plan.date_key || snapshot.as_of_date;
  const result = checkMealPlan({ targetDate, snapshot, dishMemory, plan });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

main();
```

- [ ] **Step 5: Add npm rule-check script**

Modify `package.json` scripts:

```json
"meal-plan:check": "node scripts/meal-plan-check.js"
```

- [ ] **Step 6: Run test to verify it passes**

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

- [ ] **Step 7: Manually verify CLI warning output**

Create `/tmp/meal-plan-bad-plan.json` with this content:

```json
{
  "date_key": "2026-06-26",
  "dishes": [
    {
      "name": "茄汁鳕鱼",
      "meal_role": "baby_dedicated",
      "type": "baby",
      "main_proteins": ["fish"],
      "main_vegetables": ["tomato"],
      "flavor_tags": ["tomato_sweet_sour"]
    },
    {
      "name": "随便乱炖",
      "meal_role": "adult",
      "type": "mixed",
      "main_proteins": ["beef"],
      "main_vegetables": ["秋葵", "芦笋", "油麦菜"],
      "flavor_tags": ["heavy_sauce"]
    }
  ]
}
```

Run:

```bash
npm run meal-plan:check -- --file /tmp/meal-plan-bad-plan.json --date 2026-06-26
```

Expected: exits non-zero and prints warnings with `adult_structure`, `temporary_restriction`, and `possible_inventory_mashup`.

- [ ] **Step 8: Commit**

Run:

```bash
git add package.json lib/meal-plan/rule-check.js scripts/meal-plan-check.js scripts/test-meal-plan-data.js
git commit -m "feat: add meal plan rule checks"
```

## Task 6: Final Verification And Documentation Pass

**Files:**
- Modify: `docs/meal-plan/ai/generation-rules.md`
- Modify: `docs/meal-plan/ai/daily-operation-rules.md`
- Modify: `docs/meal-plan/README.md`

- [ ] **Step 1: Update generation rules to use generated context first**

In `docs/meal-plan/ai/generation-rules.md`, update the "每次生成前读取" section so the first item is:

```md
1. `../../data/meal-plan/recommendation-context.md`
```

Then keep the stable docs as fallback/reference:

```md
2. `../shared/family-profile.md`
3. `../shared/food-safety-rules.md`
4. `../user/fridge-inventory.md`
5. `../user/preferences-summary.md`
```

Add this rule under "菜单结构":

```md
- 优先从 `../../data/meal-plan/dish-memory.json` 中的 trusted / acceptable 菜品模式选择；如果缺关键食材，可以列采购建议，不要为了库存硬拼陌生组合。
```

- [ ] **Step 2: Update daily operation rules**

In `docs/meal-plan/ai/daily-operation-rules.md`, add this after the current processing order:

```md
完成每日同步后，应运行或等待本地数据层更新：

1. 新增结构化事实到 `data/meal-plan/events.jsonl`。
2. 更新 `data/meal-plan/snapshot.json`。
3. 更新 `data/meal-plan/dish-memory.json` 中的最近出现日期和反馈。
4. 运行 `npm run meal-plan:context -- --date YYYY-MM-DD` 生成推荐上下文。
5. 生成食谱后，可用 `npm run meal-plan:check -- --file <plan.json> --date YYYY-MM-DD` 做规则检查。
```

- [ ] **Step 3: Update meal-plan README**

In `docs/meal-plan/README.md`, add a new section before "后续工作入口":

```md
## 9. 机器可读数据层

菜谱项目新增本地结构化数据层：

- `data/meal-plan/events.jsonl`：增量事实日志。
- `data/meal-plan/snapshot.json`：当前推荐状态。
- `data/meal-plan/dish-memory.json`：轻量候选菜库。
- `data/meal-plan/recommendation-context.md`：生成食谱前优先读取的短上下文。

生成新食谱前，优先运行：

```text
npm run meal-plan:context -- --date YYYY-MM-DD
```

如果把 AI 输出整理成 JSON 计划，可运行：

```text
npm run meal-plan:check -- --file /path/to/plan.json --date YYYY-MM-DD
```
```

Renumber the existing "后续工作入口" section if needed.

- [ ] **Step 4: Run full verification**

Run:

```bash
npm run test:meal-plan
```

Expected: PASS with `MEAL_PLAN_DATA_TEST_OK`.

Run:

```bash
npm run meal-plan:context -- --date 2026-06-26
```

Expected: writes `data/meal-plan/recommendation-context.md`.

Run:

```bash
node --check lib/meal-plan/data.js
node --check lib/meal-plan/rotation.js
node --check lib/meal-plan/context.js
node --check lib/meal-plan/rule-check.js
node --check scripts/meal-plan-context.js
node --check scripts/meal-plan-check.js
node --check scripts/test-meal-plan-data.js
```

Expected: no syntax errors.

- [ ] **Step 5: Check git diff scope**

Run:

```bash
git status --short
git diff --stat
```

Expected: changed files are limited to meal-plan data layer files, related docs, package scripts, and the plan.

- [ ] **Step 6: Commit**

Run:

```bash
git add docs/meal-plan/README.md docs/meal-plan/ai/generation-rules.md docs/meal-plan/ai/daily-operation-rules.md data/meal-plan/recommendation-context.md
git commit -m "docs: wire meal plan data layer workflow"
```

## Self-Review

Spec coverage:

- Structured files: Tasks 1 and 2 create `events.jsonl`, `snapshot.json`, `dish-memory.json`, and helpers.
- Light dish memory: Task 2 seeds trusted and acceptable dishes; Task 5 checks unknown mashups.
- Recommendation context: Task 4 generates `recommendation-context.md`.
- Rotation rules by dimension: Task 3 implements same dish, protein, vegetable, and flavor alerts.
- Temporary restrictions only: Task 2 seeds restrictions and explicitly tests that `paused_dishes` is absent.
- Rule checks: Task 5 implements standalone CLI checks.
- No Feishu command integration: file structure and docs keep v1 local-only.

Placeholder scan:

- This plan uses concrete file paths, commands, expected outputs, and code snippets for each implementation task.
- No unresolved placeholder sections remain.

Type consistency:

- Snapshot uses `meal_snapshot.v1` consistently.
- Dish memory uses `dish_memory.v1` consistently.
- Events use `meal_event.v1` consistently.
- Plan check input consistently uses `plan.dishes`, `meal_role`, `type`, `main_proteins`, `main_vegetables`, and `flavor_tags`.
