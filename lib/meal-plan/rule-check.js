const { collectRotationAlerts } = require('./rotation');
const { normalizeDishName } = require('./data');

function checkMealPlan({ targetDate, snapshot = {}, dishMemory = {}, plan = {} } = {}) {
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

    if (
      hasFamilyNoSpicy &&
      Array.from(tags).some((tag) => String(tag).includes('spicy') || String(tag).includes('辣'))
    ) {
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
