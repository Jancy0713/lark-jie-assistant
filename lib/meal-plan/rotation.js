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

function collectRotationAlerts({ targetDate, snapshot = {}, plannedDishes } = {}) {
  const rules = {
    ...DEFAULT_ROTATION_RULES,
    ...(snapshot.rotation_rules || {}),
  };
  const alerts = [];
  const dimensionAlertKeys = new Set();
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
      dimensionAlertKeys,
      kind: 'main_protein',
      targetDate,
      values: planned.main_proteins || [],
      recentValues: recent.proteins || [],
      cooldownDays: rules.main_protein_cooldown_days,
    });

    collectDimensionAlerts({
      alerts,
      dimensionAlertKeys,
      kind: 'main_vegetable',
      targetDate,
      values: planned.main_vegetables || [],
      recentValues: recent.vegetables || [],
      cooldownDays: rules.main_vegetable_cooldown_days,
    });

    collectDimensionAlerts({
      alerts,
      dimensionAlertKeys,
      kind: 'heavy_flavor',
      targetDate,
      values: planned.flavor_tags || [],
      recentValues: recent.flavors || [],
      cooldownDays: rules.heavy_flavor_cooldown_days,
    });
  }

  return alerts;
}

function collectDimensionAlerts({
  alerts,
  dimensionAlertKeys,
  kind,
  targetDate,
  values,
  recentValues,
  cooldownDays,
}) {
  const normalizedValues = new Set(values.map((value) => normalizeDishName(value)));
  for (const recent of recentValues) {
    const normalizedValue = normalizeDishName(recent.value);
    if (!normalizedValues.has(normalizedValue)) continue;
    if (!isWithinCooldown(targetDate, recent.date, cooldownDays)) continue;
    const alertKey = `${kind}\u0000${normalizedValue}\u0000${recent.date}`;
    if (dimensionAlertKeys.has(alertKey)) continue;
    dimensionAlertKeys.add(alertKey);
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
