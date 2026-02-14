import builtInFoods from '../data/foodLibrary.json';
import { generatePlanViaAI } from '../lib/geminiClient.js';
import { computeProteinQuality } from '../lib/scoring.js';
import { saveMealPlan, getState } from '../state.js';
import { saveMealPlanRemote } from '../lib/supabaseClient.js';
import { toast } from '../ui/toasts.js';

const withScore = (food) => {
  if (typeof food.quality_score === 'number') return food;
  const quality = computeProteinQuality({
    primarySource: food.primary_protein_source,
    detectedSources: [food.primary_protein_source]
  });
  return { ...food, quality_score: quality.score, bv_reference: quality.bvReference };
};

const computeTotals = (meals, map) => {
  const totals = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  meals.forEach((meal) => {
    meal.items.forEach((item) => {
      const food = map.get(item.food_id);
      if (!food) return;
      totals.calories += (food.calories || 0) * item.servings;
      totals.protein_g += (food.protein_g || 0) * item.servings;
      totals.carbs_g += (food.carbs_g || 0) * item.servings;
      totals.fat_g += (food.fat_g || 0) * item.servings;
      totals.fiber_g += (food.fiber_g || 0) * item.servings;
    });
  });
  Object.keys(totals).forEach((key) => (totals[key] = Math.round(totals[key] * 10) / 10));
  return totals;
};

const localFallbackPlan = (availableFoods, template) => {
  const sorted = [...availableFoods].sort((a, b) => (b.quality_score || 0) - (a.quality_score || 0));
  const pick = (tag) => sorted.find((food) => food.tags?.includes(tag)) || sorted[0];

  const breakfast = pick('breakfast');
  const lunch = template === '2m2s' ? pick('snack') : pick('lunch');
  const dinner = pick('dinner');
  const snack = pick('snack');

  const meals = [
    { meal_name: 'Breakfast', items: [{ food_id: breakfast.id, servings: 1 }] },
    { meal_name: 'Lunch', items: [{ food_id: lunch.id, servings: 1 }] },
    { meal_name: 'Dinner', items: [{ food_id: dinner.id, servings: 1 }] },
    { meal_name: 'Snack', items: [{ food_id: snack.id, servings: 1 }] }
  ];

  const map = new Map(availableFoods.map((food) => [food.id, food]));
  return {
    meals,
    totals: computeTotals(meals, map),
    reasoning: [
      'Selected highest quality available protein sources first.',
      'Prioritized complete proteins across the day.',
      'Kept lower quality sources minimal where possible.'
    ],
    missing_foods_suggestions: builtInFoods.slice(0, 5).map((food) => food.id)
  };
};

const planHtml = (plan, foodMap) => {
  if (!plan) {
    return '<div class="card bg-base-100 border border-base-300"><div class="card-body text-base-content/70">Generate a plan to see meals and macro totals.</div></div>';
  }

  const ordered = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

  return `
    <div class="space-y-4 fade-in">
      ${ordered
        .map((mealName) => {
          const meal = plan.meals?.find((item) => item.meal_name.toLowerCase() === mealName.toLowerCase()) || { meal_name: mealName, items: [] };
          return `
            <div class="card bg-base-100 border border-base-300">
              <div class="card-body">
                <h3 class="card-title">${mealName}</h3>
                <ul class="text-sm list-disc list-inside">
                  ${
                    meal.items?.length
                      ? meal.items
                          .map((item) => {
                            const food = foodMap.get(item.food_id);
                            return `<li>${food ? food.name : item.food_id} × ${item.servings}</li>`;
                          })
                          .join('')
                      : '<li class="opacity-70">No items</li>'
                  }
                </ul>
              </div>
            </div>
          `;
        })
        .join('')}

      <div class="card bg-base-100 border border-base-300">
        <div class="card-body">
          <h3 class="card-title">Totals</h3>
          <p class="text-sm">Protein ${plan.totals?.protein_g ?? 0}g · Calories ${plan.totals?.calories ?? 0} · Carbs ${plan.totals?.carbs_g ?? 0}g · Fat ${plan.totals?.fat_g ?? 0}g · Fiber ${plan.totals?.fiber_g ?? 0}g</p>
        </div>
      </div>

      <div class="card bg-base-100 border border-base-300">
        <div class="card-body">
          <h3 class="card-title">Reasoning</h3>
          <ul class="list-disc list-inside text-sm">
            ${(plan.reasoning || []).map((line) => `<li>${line}</li>`).join('')}
          </ul>
          ${(plan.missing_foods_suggestions || []).length ? `<p class="text-sm mt-2"><strong>Suggested foods to add:</strong> ${(plan.missing_foods_suggestions || []).map((id) => foodMap.get(id)?.name || id).join(', ')}</p>` : ''}
        </div>
      </div>
    </div>
  `;
};

export const renderPlanPage = (mount) => {
  const state = getState();
  let template = '3m1s';
  let generatedPlan = state.mealPlan;

  const render = () => {
    const availableFoods = [...builtInFoods.map(withScore), ...state.foods.map(withScore)];
    const foodMap = new Map(availableFoods.map((food) => [food.id, food]));

    mount.innerHTML = `
      <section class="space-y-4">
        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h1 class="card-title text-3xl">1 Day Meal Plan</h1>
            <p class="text-sm opacity-80">Uses only built-in foods and your saved foods. No invented foods.</p>
            <div class="flex flex-wrap gap-3 items-center">
              <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-primary" name="template" value="3m1s" ${template === '3m1s' ? 'checked' : ''} /> <span>3 meals + 1 snack</span></label>
              <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-primary" name="template" value="2m2s" ${template === '2m2s' ? 'checked' : ''} /> <span>2 meals + 2 snacks</span></label>
              <button class="btn btn-primary ml-auto" id="generate-plan-btn">Generate 1 day plan</button>
            </div>
          </div>
        </div>

        <div id="plan-output">${planHtml(generatedPlan, foodMap)}</div>
      </section>
    `;

    mount.querySelectorAll('input[name="template"]').forEach((input) => {
      input.onchange = () => {
        template = input.value;
      };
    });

    mount.querySelector('#generate-plan-btn').onclick = async (e) => {
      const button = e.currentTarget;
      button.classList.add('loading');

      const payload = {
        goal: state.settings.goal,
        proteinTarget: Number(state.settings.proteinTarget),
        calorieTarget: Number(state.settings.calorieTarget),
        activityLevel: state.settings.activityLevel,
        template,
        availableFoods: availableFoods.map((food) => ({
          id: food.id,
          name: food.name,
          macros: {
            calories: food.calories,
            protein_g: food.protein_g,
            carbs_g: food.carbs_g,
            fat_g: food.fat_g,
            fiber_g: food.fiber_g
          },
          score: food.quality_score,
          tags: food.tags || []
        }))
      };

      try {
        generatedPlan = await generatePlanViaAI(payload);
      } catch {
        generatedPlan = localFallbackPlan(availableFoods, template);
        toast('Worker unavailable, generated a local fallback plan.', 'warning');
      } finally {
        if (!generatedPlan.totals) {
          generatedPlan.totals = computeTotals(generatedPlan.meals || [], foodMap);
        }
        saveMealPlan(generatedPlan);
        try {
          await saveMealPlanRemote(generatedPlan);
        } catch {
          toast('Plan saved locally. Cloud sync unavailable.', 'info');
        }
        button.classList.remove('loading');
        render();
      }
    };
  };

  render();
};
