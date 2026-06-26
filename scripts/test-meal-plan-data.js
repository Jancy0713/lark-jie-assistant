const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {
  DEFAULT_ROTATION_RULES,
  RECOMMENDATION_CONTEXT_FILE,
  createEmptyDishMemory,
  createEmptySnapshot,
  normalizeDishName,
  validateSnapshot,
  validateDishMemory,
} = require('../lib/meal-plan/data');

function main() {
  assert.deepEqual(DEFAULT_ROTATION_RULES, {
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

  const snapshot = createEmptySnapshot('2026-06-25');
  assert.equal(snapshot.schema_version, 'meal_snapshot.v1');
  assert.equal(snapshot.as_of_date, '2026-06-25');
  assert.equal(typeof snapshot.updated_at, 'string');
  assert.deepEqual(snapshot.rotation_rules, DEFAULT_ROTATION_RULES);
  assert.doesNotThrow(() => validateSnapshot(snapshot));
  assert.throws(() => validateSnapshot({ schema_version: 'wrong' }));

  const emptyDishMemory = createEmptyDishMemory();
  assert.equal(emptyDishMemory.schema_version, 'dish_memory.v1');
  assert.equal(typeof emptyDishMemory.updated_at, 'string');
  assert.equal(emptyDishMemory.aliases.西红柿, '番茄');
  assert.equal(emptyDishMemory.aliases.番茄, '番茄');
  assert.deepEqual(emptyDishMemory.dishes, []);
  assert.doesNotThrow(() => validateDishMemory(emptyDishMemory));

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
  assert.throws(() =>
    validateDishMemory({ schema_version: 'dish_memory.v1', dishes: [{ name: '' }] })
  );

  const repoRoot = path.resolve(__dirname, '..');
  assert.ok(fs.existsSync(path.join(repoRoot, 'data', 'meal-plan', 'README.md')));
  assert.equal(
    RECOMMENDATION_CONTEXT_FILE,
    path.join(repoRoot, 'data', 'meal-plan', 'recommendation-context.md')
  );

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
  for (const dish of dishMemory.dishes) {
    if (dish.last_served_date) {
      assert.ok(
        dish.last_served_date <= seededSnapshot.as_of_date,
        `${dish.name}.last_served_date must not be after snapshot.as_of_date`
      );
    }
  }

  const events = readMealEvents();
  assert.ok(events.some((event) => event.type === 'actual'));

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

  const boundaryAlerts = collectRotationAlerts({
    targetDate: '2026-06-26',
    snapshot: {
      ...seededSnapshot,
      recent_served: {
        dishes: [{ date: '2026-06-19', name: '茄汁鳕鱼', status: 'served' }],
        proteins: [],
        vegetables: [],
        flavors: []
      }
    },
    plannedDishes: [{ name: '茄汁鳕鱼' }]
  });
  assert.equal(
    boundaryAlerts.some((alert) => alert.kind === 'same_dish'),
    false,
    'same dish served exactly at cooldown boundary should not alert'
  );

  const plannedSkippedAlerts = collectRotationAlerts({
    targetDate: '2026-06-26',
    snapshot: {
      ...seededSnapshot,
      recent_served: {
        dishes: [
          { date: '2026-06-25', name: '茄汁鳕鱼', status: 'planned' },
          { date: '2026-06-24', name: '茄汁鳕鱼', status: 'skipped' }
        ],
        proteins: [],
        vegetables: [],
        flavors: []
      }
    },
    plannedDishes: [{ name: '茄汁鳕鱼' }]
  });
  assert.equal(
    plannedSkippedAlerts.some((alert) => alert.kind === 'same_dish'),
    false,
    'planned or skipped same-dish history should not alert'
  );

  const duplicateDimensionAlerts = collectRotationAlerts({
    targetDate: '2026-06-26',
    snapshot: {
      ...seededSnapshot,
      recent_served: {
        dishes: [],
        proteins: [{ date: '2026-06-25', value: 'fish', source: 'baby_dedicated' }],
        vegetables: [],
        flavors: []
      }
    },
    plannedDishes: [
      { name: '清蒸鳕鱼', main_proteins: ['fish'] },
      { name: '番茄鱼片', main_proteins: ['fish'] }
    ]
  }).filter(
    (alert) =>
      alert.kind === 'main_protein' && alert.value === 'fish' && alert.recent_date === '2026-06-25'
  );
  assert.equal(
    duplicateDimensionAlerts.length,
    1,
    'duplicate dimension values across planned dishes should dedupe by kind/value/recent_date'
  );

  assert.deepEqual(
    collectRotationAlerts({
      targetDate: '2026-06-26',
      plannedDishes: [{ name: '茄汁鳕鱼', main_proteins: ['fish'] }]
    }),
    [],
    'missing snapshot should return an empty alert array when no recent state exists'
  );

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

  const extraAdultDishResult = checkMealPlan({
    targetDate: '2026-06-26',
    snapshot: createEmptySnapshot('2026-06-26'),
    dishMemory,
    plan: {
      date_key: '2026-06-26',
      dishes: [
        { name: '清蒸牛肉', meal_role: 'adult', type: 'meat', main_proteins: ['beef'] },
        { name: '鸡肉杂蔬', meal_role: 'adult', type: 'mixed', main_proteins: ['chicken'] },
        { name: '蒜蓉油麦菜', meal_role: 'adult', type: 'vegetarian', main_vegetables: ['油麦菜'] },
        { name: '番茄汤', meal_role: 'adult', type: 'soup', main_vegetables: ['tomato'] }
      ]
    }
  });
  assert.ok(
    extraAdultDishResult.warnings.some((warning) => warning.kind === 'adult_structure'),
    'extra adult dishes outside the 2 meat/mixed + 1 vegetarian structure should warn'
  );

  const spicyAdultPlan = {
    date_key: '2026-06-26',
    dishes: [
      {
        name: '微辣牛肉',
        meal_role: 'adult',
        type: 'meat',
        main_proteins: ['beef'],
        main_vegetables: ['甜椒'],
        flavor_tags: ['spicy']
      },
      {
        name: '鸡肉杂蔬',
        meal_role: 'adult',
        type: 'mixed',
        main_proteins: ['chicken'],
        main_vegetables: ['胡萝卜'],
        flavor_tags: ['light_savory']
      },
      {
        name: '蒜蓉油麦菜',
        meal_role: 'adult',
        type: 'vegetarian',
        main_vegetables: ['油麦菜'],
        flavor_tags: ['garlic']
      }
    ]
  };
  const futureNoSpicyResult = checkMealPlan({
    targetDate: '2026-06-30',
    snapshot: {
      ...createEmptySnapshot('2026-06-30'),
      temporary_restrictions: [
        { subject: 'family', rule: 'no_spicy', start_date: '2026-07-01', end_date: '2026-07-10' }
      ]
    },
    dishMemory,
    plan: spicyAdultPlan
  });
  assert.equal(
    futureNoSpicyResult.warnings.some((warning) => warning.kind === 'temporary_restriction'),
    false,
    'future no_spicy restrictions should not warn before start_date'
  );

  const expiredNoSpicyResult = checkMealPlan({
    targetDate: '2026-07-11',
    snapshot: {
      ...createEmptySnapshot('2026-07-11'),
      temporary_restrictions: [
        { subject: 'family', rule: 'no_spicy', start_date: '2026-07-01', end_date: '2026-07-10' }
      ]
    },
    dishMemory,
    plan: spicyAdultPlan
  });
  assert.equal(
    expiredNoSpicyResult.warnings.some((warning) => warning.kind === 'temporary_restriction'),
    false,
    'expired no_spicy restrictions should not warn after end_date'
  );

  const activeNoSpicyResult = checkMealPlan({
    targetDate: '2026-07-10',
    snapshot: {
      ...createEmptySnapshot('2026-07-10'),
      temporary_restrictions: [
        { subject: 'family', rule: 'no_spicy', start_date: '2026-07-01', end_date: '2026-07-10' }
      ]
    },
    dishMemory,
    plan: spicyAdultPlan
  });
  assert.ok(
    activeNoSpicyResult.warnings.some((warning) => warning.kind === 'temporary_restriction'),
    'active no_spicy restrictions should warn on inclusive end_date'
  );

  let scalarFieldResult;
  assert.doesNotThrow(() => {
    scalarFieldResult = checkMealPlan({
      targetDate: '2026-06-26',
      snapshot: {
        ...createEmptySnapshot('2026-06-26'),
        temporary_restrictions: [
          { subject: 'family', rule: 'no_spicy', start_date: '2026-06-01', end_date: null },
          {
            subject: 'baby',
            rule: 'avoid_sour_and_scratchy_food',
            start_date: '2026-06-01',
            end_date: null
          }
        ]
      },
      dishMemory,
      plan: {
        date_key: '2026-06-26',
        dishes: [
          {
            name: '辣味牛肉',
            meal_role: 'adult',
            type: 'meat',
            main_proteins: 'beef',
            main_vegetables: ['甜椒'],
            flavor_tags: 'spicy'
          },
          {
            name: '番茄宝宝餐',
            meal_role: 'baby_dedicated',
            type: 'baby',
            main_proteins: [],
            main_vegetables: 'tomato',
            flavor_tags: []
          }
        ]
      }
    });
  });
  assert.ok(
    scalarFieldResult.warnings.some(
      (warning) => warning.kind === 'temporary_restriction' && warning.dish === '辣味牛肉'
    ),
    'scalar flavor_tags should still trigger family no_spicy warnings'
  );
  assert.ok(
    scalarFieldResult.warnings.some(
      (warning) => warning.kind === 'temporary_restriction' && warning.dish === '番茄宝宝餐'
    ),
    'scalar main_vegetables should still trigger baby sour/scratchy warnings'
  );

  const missingFileCliResult = spawnSync(
    process.execPath,
    [path.join(repoRoot, 'scripts', 'meal-plan-check.js')],
    { encoding: 'utf8' }
  );
  assert.notEqual(missingFileCliResult.status, 0);
  assert.match(
    missingFileCliResult.stderr,
    /^Usage: node scripts\/meal-plan-check\.js --file path\/to\/plan\.json --date YYYY-MM-DD\n$/
  );
  assert.equal(missingFileCliResult.stderr.includes('at main'), false);

  console.log('MEAL_PLAN_DATA_TEST_OK');
}

main();
