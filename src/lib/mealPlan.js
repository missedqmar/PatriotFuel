// The worker uses these four slot names for both templates.
const slots = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export const preparePlan = (plan, foods, template) => {
  if (!Array.isArray(plan?.meals) || plan.meals.length !== slots.length) {
    throw new Error('Expected four meal slots');
  }

  // Only count the portions that will appear on screen. Ignore model totals.
  const totals = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  const meals = slots.map((slot) => {
    const meal = plan.meals.find((m) => m?.meal_name?.toLowerCase() === slot.toLowerCase());
    if (!Array.isArray(meal?.items) || !meal.items.length) throw new Error('Missing meal');

    const items = meal.items.map(({ food_id, servings }) => {
      const food = foods.get(food_id);
      if (!food || !Number.isFinite(servings) || servings <= 0) throw new Error('Invalid portion');
      for (const key of Object.keys(totals)) {
        totals[key] += (food[key] ?? 0) * servings;
      }
      return { food_id, servings };
    });
    return { meal_name: slot, items };
  });

  for (const key of Object.keys(totals)) {
    totals[key] = Math.round(totals[key] * 10) / 10;
    if (!Number.isFinite(totals[key])) throw new Error('Invalid meal total');
  }

  return {
    template,
    localExample: plan.localExample === true,
    meals,
    totals,
    reasoning: Array.isArray(plan.reasoning) ? plan.reasoning.filter((line) => typeof line === 'string') : [],
    missing_foods_suggestions: Array.isArray(plan.missing_foods_suggestions)
      ? plan.missing_foods_suggestions.filter((id) => foods.has(id)).slice(0, 5)
      : []
  };
};

export const localFallbackPlan = (foods, template) => {
  const sorted = [...foods.values()].sort((a, b) => (b.quality_score || 0) - (a.quality_score || 0));
  const meals = slots.map((slot) => {
    const tag = template === '2m2s' && slot === 'Lunch' ? 'snack' : slot.toLowerCase();
    const food = sorted.find((item) => item.tags?.includes(tag)) || sorted[0];
    return { meal_name: slot, items: [{ food_id: food.id, servings: 1 }] };
  });

  return preparePlan({
    localExample: true,
    meals,
    reasoning: [
      'Local example only. Each slot uses one serving of the highest-scoring food with a matching meal tag.',
      'This example does not account for your calorie or protein targets.'
    ]
  }, foods, template);
};
