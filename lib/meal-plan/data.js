const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const MEAL_PLAN_DATA_DIR = path.join(ROOT_DIR, 'data', 'meal-plan');
const EVENTS_FILE = path.join(MEAL_PLAN_DATA_DIR, 'events.jsonl');
const SNAPSHOT_FILE = path.join(MEAL_PLAN_DATA_DIR, 'snapshot.json');
const DISH_MEMORY_FILE = path.join(MEAL_PLAN_DATA_DIR, 'dish-memory.json');
const RECOMMENDATION_CONTEXT_FILE = path.join(MEAL_PLAN_DATA_DIR, 'recommendation-context.md');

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

function readJsonFile(filePath, fallbackValue) {
  if (!fs.existsSync(filePath)) {
    return fallbackValue;
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  if (raw.trim() === '') {
    return fallbackValue;
  }

  return JSON.parse(raw);
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readJsonLines(filePath) {
  if (!fs.existsSync(filePath)) {
    return [];
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function appendJsonLine(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(value)}\n`, 'utf8');
}

function createEmptySnapshot(asOfDate) {
  return {
    schema_version: 'meal_snapshot.v1',
    as_of_date: asOfDate,
    updated_at: '',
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
  if (typeof name !== 'string') {
    return '';
  }

  let normalized = name.trim();
  for (const [from, to] of Object.entries(aliases || {})) {
    normalized = normalized.split(from).join(to);
  }
  return normalized;
}

function assertArray(value, pathLabel) {
  if (!Array.isArray(value)) {
    throw new Error(`${pathLabel} must be an array`);
  }
}

function assertObject(value, pathLabel) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${pathLabel} must be an object`);
  }
}

function validateSnapshot(snapshot) {
  assertObject(snapshot, 'snapshot');

  if (snapshot.schema_version !== 'meal_snapshot.v1') {
    throw new Error('snapshot.schema_version must be meal_snapshot.v1');
  }

  if (typeof snapshot.as_of_date !== 'string') {
    throw new Error('snapshot.as_of_date must be a string');
  }

  if (typeof snapshot.updated_at !== 'string') {
    throw new Error('snapshot.updated_at must be a string');
  }

  assertObject(snapshot.inventory, 'snapshot.inventory');
  assertArray(snapshot.inventory.priority, 'snapshot.inventory.priority');
  assertArray(snapshot.inventory.refrigerated, 'snapshot.inventory.refrigerated');
  assertArray(snapshot.inventory.frozen, 'snapshot.inventory.frozen');
  assertArray(snapshot.inventory.pantry, 'snapshot.inventory.pantry');
  assertArray(snapshot.inventory.sauces, 'snapshot.inventory.sauces');
  assertArray(snapshot.inventory.possibly_unavailable, 'snapshot.inventory.possibly_unavailable');

  assertObject(snapshot.recent_served, 'snapshot.recent_served');
  assertArray(snapshot.recent_served.dishes, 'snapshot.recent_served.dishes');
  assertArray(snapshot.recent_served.proteins, 'snapshot.recent_served.proteins');
  assertArray(snapshot.recent_served.vegetables, 'snapshot.recent_served.vegetables');
  assertArray(snapshot.recent_served.flavors, 'snapshot.recent_served.flavors');

  assertObject(snapshot.weekly_goals, 'snapshot.weekly_goals');
  assertArray(snapshot.weekly_goals.baby_fish_served_dates, 'snapshot.weekly_goals.baby_fish_served_dates');
  assertArray(snapshot.weekly_goals.baby_shrimp_served_dates, 'snapshot.weekly_goals.baby_shrimp_served_dates');
  assertArray(snapshot.weekly_goals.egg_served_dates, 'snapshot.weekly_goals.egg_served_dates');
  assertArray(snapshot.weekly_goals.shiitake_served_dates, 'snapshot.weekly_goals.shiitake_served_dates');

  assertArray(snapshot.temporary_restrictions, 'snapshot.temporary_restrictions');
  assertObject(snapshot.rotation_rules, 'snapshot.rotation_rules');
  for (const key of Object.keys(DEFAULT_ROTATION_RULES)) {
    if (!(key in snapshot.rotation_rules)) {
      throw new Error(`snapshot.rotation_rules.${key} is required`);
    }
  }
  assertArray(snapshot.open_questions, 'snapshot.open_questions');

  return snapshot;
}

function validateDishMemory(dishMemory) {
  assertObject(dishMemory, 'dishMemory');

  if (dishMemory.schema_version !== 'dish_memory.v1') {
    throw new Error('dishMemory.schema_version must be dish_memory.v1');
  }

  assertArray(dishMemory.dishes, 'dishMemory.dishes');

  dishMemory.dishes.forEach((dish, index) => {
    assertObject(dish, `dishMemory.dishes[${index}]`);

    if (typeof dish.name !== 'string' || dish.name.trim() === '') {
      throw new Error(`dishMemory.dishes[${index}].name must be a non-empty string`);
    }

    assertArray(dish.meal_roles, `dishMemory.dishes[${index}].meal_roles`);
    assertArray(dish.main_proteins, `dishMemory.dishes[${index}].main_proteins`);
    assertArray(dish.main_vegetables, `dishMemory.dishes[${index}].main_vegetables`);
    assertArray(dish.flavor_tags, `dishMemory.dishes[${index}].flavor_tags`);
  });

  return dishMemory;
}

function readSnapshot() {
  return validateSnapshot(readJsonFile(SNAPSHOT_FILE, createEmptySnapshot('')));
}

function writeSnapshot(snapshot) {
  validateSnapshot(snapshot);
  writeJsonFile(SNAPSHOT_FILE, snapshot);
}

function createEmptyDishMemory() {
  return {
    schema_version: 'dish_memory.v1',
    updated_at: '',
    aliases: { ...DEFAULT_ALIASES },
    dishes: [],
  };
}

function readDishMemory() {
  return validateDishMemory(readJsonFile(DISH_MEMORY_FILE, createEmptyDishMemory()));
}

function writeDishMemory(dishMemory) {
  validateDishMemory(dishMemory);
  writeJsonFile(DISH_MEMORY_FILE, dishMemory);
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
  createEmptyDishMemory,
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
