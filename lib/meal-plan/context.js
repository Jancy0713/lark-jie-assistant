function buildRecommendationContext({ targetDate, snapshot, dishMemory }) {
  const lines = [];
  const restrictions = snapshot.temporary_restrictions || [];
  const priorityInventory = (snapshot.inventory && snapshot.inventory.priority) || [];
  const recentDishes = (snapshot.recent_served && snapshot.recent_served.dishes) || [];
  const rules = snapshot.rotation_rules || {};
  const candidateDishes = ((dishMemory && dishMemory.dishes) || []).filter((dish) =>
    ['trusted', 'acceptable'].includes(dish.category)
  );
  const openQuestions = snapshot.open_questions || [];

  lines.push('# Meal Recommendation Context');
  lines.push('');
  lines.push(`Date target: ${targetDate}`);
  lines.push('');
  lines.push('## Active Temporary Restrictions');
  lines.push('');
  for (const item of restrictions) {
    const end = item.end_date || 'until updated';
    lines.push(`- ${item.start_date} to ${end}: ${item.reason}`);
  }
  if (restrictions.length === 0) {
    lines.push('- None recorded.');
  }
  lines.push('');
  lines.push('## Priority Inventory');
  lines.push('');
  for (const item of priorityInventory) {
    const note = item.notes ? `; ${item.notes}` : '';
    lines.push(`- ${item.name}: ${item.status || 'available'}${note}`);
  }
  if (priorityInventory.length === 0) {
    lines.push('- None recorded.');
  }
  lines.push('- Use only 1-2 priority green vegetables per day unless explicitly requested.');
  lines.push('');
  lines.push('## Recent Actual Meals');
  lines.push('');
  for (const dish of recentDishes) {
    lines.push(`- ${dish.date}: ${dish.name} (${dish.meal_role || 'unknown'}, ${dish.status || 'unknown'}).`);
  }
  if (recentDishes.length === 0) {
    lines.push('- None recorded.');
  }
  lines.push('- Planned but not served meals must not count as eaten.');
  lines.push('');
  lines.push('## Rotation Alerts');
  lines.push('');
  lines.push(`- Avoid repeating same dish within ${rules.same_dish_cooldown_days} days.`);
  lines.push(
    `- Avoid repeating main protein within ${rules.main_protein_cooldown_days} days unless justified.`
  );
  lines.push(
    `- Avoid repeating main vegetable within ${rules.main_vegetable_cooldown_days} days unless short shelf life requires it.`
  );
  lines.push(`- Avoid repeating heavy flavor tags within ${rules.heavy_flavor_cooldown_days} days.`);
  lines.push('');
  lines.push('## Candidate Dishes To Prefer');
  lines.push('');
  for (const dish of candidateDishes) {
    lines.push(`- ${dish.name}: ${dish.category}; ${dish.notes || ''}`);
  }
  if (candidateDishes.length === 0) {
    lines.push('- None recorded.');
  }
  lines.push('- Use trusted or acceptable dish memory before inventing new ingredient combinations.');
  lines.push(
    '- If inventory lacks a key ingredient for a real dish, list it as a small shopping suggestion instead of forcing a mashup.'
  );
  lines.push('');
  lines.push('## Open Questions');
  lines.push('');
  for (const question of openQuestions) {
    lines.push(`- ${question}`);
  }
  if (openQuestions.length === 0) {
    lines.push('- None recorded.');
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
