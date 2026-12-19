import { escapeHtml } from '../ui/escapeHtml.js';
import { localFallbackPlan, preparePlan } from '../lib/mealPlan.js';
import { APP_CONFIG } from '../config.js';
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

const planHtml = (plan, foodMap) => {
  if (!plan) {
    return '<div class="card bg-base-100 border border-base-300"><div class="card-body text-base-content/70">Generate a plan to see meals and macro totals.</div></div>';
  }

  const labels = plan.template === '2m2s'
    ? ['Breakfast', 'Snack 1', 'Dinner', 'Snack 2']
    : ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

  return `
    <div class="space-y-4 fade-in">
      ${plan.localExample ? '<p class="alert alert-info">Example portions only. This is not a full day of food or a target-based plan.</p>' : ''}
      ${plan.meals
        .map((meal, index) => {
          return `
            <div class="card bg-base-100 border border-base-300">
              <div class="card-body">
                <h3 class="card-title">${labels[index]}</h3>
                <ul class="text-sm list-disc list-inside">
                  ${
                    meal.items?.length
                      ? meal.items
                          .map((item) => {
                            const food = foodMap.get(item.food_id);
                            return `<li>${escapeHtml(food.name)} × ${item.servings}</li>`;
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
            ${(plan.reasoning || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>
          ${(plan.missing_foods_suggestions || []).length ? `<p class="text-sm mt-2"><strong>Suggested foods to add:</strong> ${(plan.missing_foods_suggestions || []).map((id) => escapeHtml(foodMap.get(id).name)).join(', ')}</p>` : ''}
        </div>
      </div>
    </div>
  `;
};

export const renderPlanPage = (mount) => {
  const state = getState();
  let template = state.mealPlan?.template || '3m1s';
  let generatedPlan = state.mealPlan;

  const render = () => {
    const availableFoods = [...builtInFoods.map(withScore), ...state.foods.map(withScore)];
    const foodMap = new Map(availableFoods.map((food) => [food.id, food]));

    // Refresh totals after edits and ignore stale plans that reference deleted foods.
    if (generatedPlan) {
      try {
        generatedPlan = preparePlan(generatedPlan, foodMap, generatedPlan.template || '3m1s');
      } catch {
        generatedPlan = null;
        toast('Your saved plan no longer matches your library. Generate a new plan.', 'info');
      }
    }

    mount.innerHTML = `
      <section class="space-y-4">
        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h1 class="card-title text-3xl">1 Day Meal Plan</h1>
            <p class="text-sm opacity-80">Uses built-in foods and your saved foods. Local examples do not target your daily goals.</p>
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
      button.disabled = true;
      button.classList.add('loading');
      mount.querySelectorAll('input[name="template"]').forEach((input) => (input.disabled = true));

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
        const response = await generatePlanViaAI(payload);
        generatedPlan = preparePlan(response, foodMap, template);
      } catch {
        generatedPlan = localFallbackPlan(foodMap, template);
        if (APP_CONFIG.workerBaseUrl) toast('Could not use the worker plan. Showing a local example.', 'warning');
      }

      saveMealPlan(generatedPlan);
      try {
        await saveMealPlanRemote(generatedPlan);
      } catch {
        toast('Plan saved locally. Cloud sync unavailable.', 'info');
      }
      if (button.isConnected) render();
    };
  };

  render();
};
