import { escapeHtml } from '../ui/escapeHtml.js';
import { deleteRemoteFood, upsertRemoteFood } from '../lib/supabaseClient.js';
import { deleteFoodById, getState, saveFood } from '../state.js';
import { closeModal, openModal } from '../ui/modal.js';
import { toast } from '../ui/toasts.js';

const inTier = (score, tier) => {
  if (tier === 'all') return true;
  if (tier === 'high') return score >= 80;
  if (tier === 'medium') return score >= 50 && score <= 79;
  return score <= 49;
};

export const renderLibraryPage = (mount) => {
  const state = getState();
  let search = '';
  let tier = 'all';

  const render = () => {
    const foods = state.foods
      .filter((food) => food.name.toLowerCase().includes(search.toLowerCase()))
      .filter((food) => inTier(food.quality_score || 0, tier));

    mount.innerHTML = `
      <section class="space-y-4">
        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h1 class="card-title text-3xl">Food Library</h1>
            <p class="text-sm opacity-80">Saved items with protein quality scores and sources.</p>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input id="library-search" class="input input-bordered" placeholder="Search by name" value="${escapeHtml(search)}" />
              <select id="library-tier" class="select select-bordered">
                <option value="all" ${tier === 'all' ? 'selected' : ''}>All quality tiers</option>
                <option value="high" ${tier === 'high' ? 'selected' : ''}>High (80-100)</option>
                <option value="medium" ${tier === 'medium' ? 'selected' : ''}>Medium (50-79)</option>
                <option value="low" ${tier === 'low' ? 'selected' : ''}>Low (0-49)</option>
              </select>
              <div class="text-sm self-center opacity-70">${foods.length} item(s)</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          ${
            foods.length
              ? foods
                  .map(
                    (food) => `
                <article class="card bg-base-100 border border-base-300 shadow-sm">
                  <div class="card-body">
                    <h3 class="card-title text-lg">${escapeHtml(food.name)}</h3>
                    <p class="text-xs opacity-70">Serving: ${escapeHtml(food.serving_size)}</p>
                    <p class="text-sm">Protein ${escapeHtml(food.protein_g)}g · Calories ${escapeHtml(food.calories)} · Carbs ${escapeHtml(food.carbs_g)}g · Fat ${escapeHtml(food.fat_g)}g · Fiber ${escapeHtml(food.fiber_g)}g</p>
                    <div class="flex flex-wrap gap-2">
                      <span class="badge badge-primary">Score ${escapeHtml(food.quality_score ?? 0)}</span>
                      <span class="badge badge-outline">Primary: ${escapeHtml(food.primary_protein_source || 'unknown')}</span>
                    </div>
                    <div class="card-actions justify-end">
                      <button class="btn btn-sm" data-edit="${escapeHtml(food.id)}">Edit</button>
                      <button class="btn btn-sm btn-error btn-outline" data-delete="${escapeHtml(food.id)}">Delete</button>
                    </div>
                  </div>
                </article>
              `
                  )
                  .join('')
              : '<div class="col-span-full card bg-base-100 border border-base-300"><div class="card-body text-base-content/70">No saved foods yet. Analyze and save foods first.</div></div>'
          }
        </div>
      </section>
    `;

    mount.querySelector('#library-search').oninput = (e) => {
      search = e.target.value;
      const { selectionStart, selectionEnd } = e.target;
      render();
      const input = mount.querySelector('#library-search');
      input.focus();
      input.setSelectionRange(selectionStart, selectionEnd);
    };
    mount.querySelector('#library-tier').onchange = (e) => {
      tier = e.target.value;
      render();
    };

    mount.querySelectorAll('[data-delete]').forEach((button) => {
      button.onclick = async () => {
        const id = button.dataset.delete;
        deleteFoodById(id);
        try {
          await deleteRemoteFood(id);
        } catch {
          toast('Deleted locally. Cloud sync unavailable.', 'info');
        }
        render();
      };
    });

    mount.querySelectorAll('[data-edit]').forEach((button) => {
      button.onclick = () => {
        const food = state.foods.find((item) => item.id === button.dataset.edit);
        if (!food) return;
        openModal({
          title: 'Edit food',
          contentHtml: `
            <div class="grid grid-cols-2 gap-2">
              <label class="form-control col-span-2"><span class="label-text">Name</span><input id="food-name" class="input input-bordered" value="${escapeHtml(food.name)}"/></label>
              <label class="form-control"><span class="label-text">Serving</span><input id="food-serving" class="input input-bordered" value="${escapeHtml(food.serving_size)}"/></label>
              <label class="form-control"><span class="label-text">Calories</span><input id="food-cal" type="number" class="input input-bordered" value="${escapeHtml(food.calories)}"/></label>
              <label class="form-control"><span class="label-text">Protein</span><input id="food-pro" type="number" class="input input-bordered" value="${escapeHtml(food.protein_g)}"/></label>
              <label class="form-control"><span class="label-text">Carbs</span><input id="food-carb" type="number" class="input input-bordered" value="${escapeHtml(food.carbs_g)}"/></label>
              <label class="form-control"><span class="label-text">Fat</span><input id="food-fat" type="number" class="input input-bordered" value="${escapeHtml(food.fat_g)}"/></label>
              <label class="form-control"><span class="label-text">Fiber</span><input id="food-fiber" type="number" class="input input-bordered" value="${escapeHtml(food.fiber_g)}"/></label>
            </div>
          `,
          onConfirm: async () => {
            const updated = {
              ...food,
              name: document.getElementById('food-name').value,
              serving_size: document.getElementById('food-serving').value,
              calories: Number(document.getElementById('food-cal').value) || 0,
              protein_g: Number(document.getElementById('food-pro').value) || 0,
              carbs_g: Number(document.getElementById('food-carb').value) || 0,
              fat_g: Number(document.getElementById('food-fat').value) || 0,
              fiber_g: Number(document.getElementById('food-fiber').value) || 0
            };
            saveFood(updated);
            try {
              await upsertRemoteFood(updated);
            } catch {
              toast('Updated locally. Cloud sync unavailable.', 'info');
            }
            closeModal();
            render();
          }
        });
      };
    });
  };

  render();
};
