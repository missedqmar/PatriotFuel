import { escapeHtml } from '../ui/escapeHtml.js';
import { parseInputToAnalysis, updateAnalysis } from '../lib/parse.js';
import { getState, saveFood, setAnalysisResult } from '../state.js';
import { runOcr } from '../lib/ocr.js';
import { closeModal, openModal } from '../ui/modal.js';
import { toast } from '../ui/toasts.js';
import { upsertRemoteFood } from '../lib/supabaseClient.js';

const numberValue = (value) => {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const resultCard = (result) => {
  if (!result) {
    return `
      <div class="card bg-base-100 border border-base-300">
        <div class="card-body">
          <p class="text-base-content/70">Analyze a label to see macros, protein source quality, and score details.</p>
        </div>
      </div>
    `;
  }

  return `
    <div class="card bg-base-100 border border-base-300 shadow-sm fade-in">
      <div class="card-body gap-3">
        <div class="flex flex-wrap justify-between gap-2 items-start">
          <div>
            <h3 class="text-xl font-semibold">${escapeHtml(result.name_guess || 'Food result')}</h3>
            <p class="text-sm opacity-70">Confidence: <span class="badge badge-outline">${escapeHtml(result.parse_confidence || 'Low')}</span></p>
          </div>
          <div class="text-right">
            <p class="text-sm opacity-70">PatriotFuel Protein Quality Score</p>
            <p class="text-3xl font-bold">${escapeHtml(result.quality_score ?? '-')}<span class="text-sm font-medium">/100</span></p>
          </div>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div class="stat bg-base-200 rounded-box p-2"><div class="stat-title text-xs">Calories</div><div class="stat-value text-xl">${escapeHtml(result.calories ?? '-')}</div></div>
          <div class="stat bg-base-200 rounded-box p-2"><div class="stat-title text-xs">Protein</div><div class="stat-value text-xl">${escapeHtml(result.protein_g ?? '-')}g</div></div>
          <div class="stat bg-base-200 rounded-box p-2"><div class="stat-title text-xs">Carbs</div><div class="stat-value text-xl">${escapeHtml(result.carbs_g ?? '-')}g</div></div>
          <div class="stat bg-base-200 rounded-box p-2"><div class="stat-title text-xs">Fat</div><div class="stat-value text-xl">${escapeHtml(result.fat_g ?? '-')}g</div></div>
          <div class="stat bg-base-200 rounded-box p-2"><div class="stat-title text-xs">Fiber</div><div class="stat-value text-xl">${escapeHtml(result.fiber_g ?? '-')}g</div></div>
        </div>

        <div class="text-sm space-y-1">
          <p><strong>Serving:</strong> ${escapeHtml(result.serving_size_text || 'Not found')}</p>
          <p><strong>Primary protein source:</strong> ${escapeHtml(result.primarySource || 'unknown')}</p>
          <p><strong>Detected sources:</strong> ${escapeHtml((result.detectedSources || []).join(', ') || 'None detected')}</p>
          <p><strong>BV reference:</strong> ${escapeHtml(result.bv_reference ?? '-')}</p>
        </div>

        <ul class="list-disc list-inside text-sm bg-base-200 rounded-box p-3">
          ${(result.explanation || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
        </ul>

        <div class="card-actions justify-end">
          <button class="btn" id="edit-fields-btn">Edit fields</button>
          <button class="btn btn-primary" id="save-library-btn">Save to Library</button>
        </div>
      </div>
    </div>
  `;
};

export const renderAnalyzePage = (mount) => {
  const state = getState();
  let activeTab = 'paste';
  let ocrText = '';
  let currentResult = state.analysisResult;

  const render = () => {
    mount.innerHTML = `
      <section class="space-y-6">
        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h1 class="card-title text-3xl">Analyze Protein Quality</h1>
            <p class="text-sm opacity-80">Paste product text or upload a nutrition label photo. PatriotFuel estimates protein source quality for educational use.</p>

            <div class="tabs tabs-boxed w-fit">
              <button class="tab ${activeTab === 'paste' ? 'tab-active' : ''}" id="tab-paste">Paste</button>
              <button class="tab ${activeTab === 'photo' ? 'tab-active' : ''}" id="tab-photo">Photo OCR</button>
            </div>

            <div id="analyze-input-zone"></div>
          </div>
        </div>

        <div id="result-zone">${resultCard(currentResult)}</div>
      </section>
    `;

    const zone = mount.querySelector('#analyze-input-zone');

    if (activeTab === 'paste') {
      zone.innerHTML = `
        <textarea id="paste-input" class="textarea textarea-bordered min-h-52 w-full" placeholder="Paste nutrition label text, ingredients, or an entire product webpage..."></textarea>
        <div class="mt-3">
          <button class="btn btn-primary" id="analyze-paste-btn">Analyze</button>
        </div>
      `;

      zone.querySelector('#analyze-paste-btn').onclick = async () => {
        const raw = zone.querySelector('#paste-input').value.trim();
        if (!raw) {
          toast('Add text to analyze first.', 'warning');
          return;
        }
        zone.querySelector('#analyze-paste-btn').classList.add('loading');
        try {
          currentResult = await parseInputToAnalysis(raw);
          setAnalysisResult(currentResult);
          mount.querySelector('#result-zone').innerHTML = resultCard(currentResult);
          attachResultActions();
        } catch {
          toast('Unable to analyze text right now.', 'error');
        } finally {
          zone.querySelector('#analyze-paste-btn').classList.remove('loading');
        }
      };
    } else {
      zone.innerHTML = `
        <input id="ocr-file" type="file" class="file-input file-input-bordered w-full max-w-lg" accept="image/*" />
        <progress id="ocr-progress" class="progress progress-primary w-full mt-3 hidden" value="0" max="100"></progress>
        <textarea id="ocr-output" class="textarea textarea-bordered min-h-44 w-full mt-3" placeholder="OCR output appears here so you can edit it.">${escapeHtml(ocrText)}</textarea>
        <div class="mt-3 flex gap-2">
          <button class="btn" id="run-ocr-btn">Run OCR</button>
          <button class="btn btn-primary" id="analyze-ocr-btn">Analyze OCR text</button>
        </div>
      `;

      const progress = zone.querySelector('#ocr-progress');
      zone.querySelector('#run-ocr-btn').onclick = async () => {
        const file = zone.querySelector('#ocr-file').files?.[0];
        if (!file) {
          toast('Choose a photo first.', 'warning');
          return;
        }
        progress.classList.remove('hidden');
        progress.value = 0;
        zone.querySelector('#run-ocr-btn').classList.add('loading');
        try {
          ocrText = await runOcr(file, (pct) => (progress.value = pct));
          zone.querySelector('#ocr-output').value = ocrText;
          toast('OCR complete. You can edit text before analyzing.', 'success');
        } catch {
          toast('OCR failed for this image.', 'error');
        } finally {
          zone.querySelector('#run-ocr-btn').classList.remove('loading');
        }
      };

      zone.querySelector('#analyze-ocr-btn').onclick = async () => {
        const raw = zone.querySelector('#ocr-output').value.trim();
        if (!raw) {
          toast('OCR text is empty.', 'warning');
          return;
        }
        zone.querySelector('#analyze-ocr-btn').classList.add('loading');
        try {
          currentResult = await parseInputToAnalysis(raw);
          setAnalysisResult(currentResult);
          mount.querySelector('#result-zone').innerHTML = resultCard(currentResult);
          attachResultActions();
        } catch {
          toast('Unable to analyze OCR text.', 'error');
        } finally {
          zone.querySelector('#analyze-ocr-btn').classList.remove('loading');
        }
      };
    }

    mount.querySelector('#tab-paste').onclick = () => {
      activeTab = 'paste';
      render();
    };
    mount.querySelector('#tab-photo').onclick = () => {
      activeTab = 'photo';
      render();
    };

    attachResultActions();
  };

  const attachResultActions = () => {
    const saveBtn = mount.querySelector('#save-library-btn');
    const editBtn = mount.querySelector('#edit-fields-btn');

    if (saveBtn) {
      saveBtn.onclick = async () => {
        if (!currentResult) return;
        const payload = {
          id: crypto.randomUUID(),
          name: currentResult.name_guess || 'Untitled food',
          serving_size: currentResult.serving_size_text || '1 serving',
          calories: currentResult.calories || 0,
          protein_g: currentResult.protein_g || 0,
          carbs_g: currentResult.carbs_g || 0,
          fat_g: currentResult.fat_g || 0,
          fiber_g: currentResult.fiber_g || 0,
          ingredients_text: currentResult.ingredients_text || '',
          detected_sources: currentResult.detectedSources || [],
          primary_protein_source: currentResult.primarySource || 'unknown',
          bv_reference: currentResult.bv_reference || 59,
          quality_score: currentResult.quality_score || 0,
          confidence: currentResult.parse_confidence || 'Low',
          tags: ['saved']
        };

        saveFood(payload);
        try {
          await upsertRemoteFood(payload);
        } catch {
          toast('Saved locally. Cloud sync will retry when available.', 'info');
          return;
        }
        toast('Saved to your Food Library.', 'success');
      };
    }

    if (editBtn) {
      editBtn.onclick = () => {
        if (!currentResult) return;
        openModal({
          title: 'Edit analyzed fields',
          contentHtml: `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
              <label class="form-control"><span class="label-text">Name</span><input id="edit-name" class="input input-bordered" value="${escapeHtml(currentResult.name_guess || '')}"/></label>
              <label class="form-control"><span class="label-text">Serving</span><input id="edit-serving" class="input input-bordered" value="${escapeHtml(currentResult.serving_size_text || '')}"/></label>
              <label class="form-control"><span class="label-text">Calories</span><input id="edit-cal" class="input input-bordered" type="number" value="${escapeHtml(currentResult.calories || 0)}"/></label>
              <label class="form-control"><span class="label-text">Protein (g)</span><input id="edit-protein" class="input input-bordered" type="number" value="${escapeHtml(currentResult.protein_g || 0)}"/></label>
              <label class="form-control"><span class="label-text">Carbs (g)</span><input id="edit-carbs" class="input input-bordered" type="number" value="${escapeHtml(currentResult.carbs_g || 0)}"/></label>
              <label class="form-control"><span class="label-text">Fat (g)</span><input id="edit-fat" class="input input-bordered" type="number" value="${escapeHtml(currentResult.fat_g || 0)}"/></label>
              <label class="form-control md:col-span-2"><span class="label-text">Ingredients</span><textarea id="edit-ingredients" class="textarea textarea-bordered min-h-28">${escapeHtml(currentResult.ingredients_text || '')}</textarea></label>
            </div>
          `,
          onConfirm: () => {
            currentResult = updateAnalysis(currentResult, {
              name_guess: document.getElementById('edit-name').value,
              serving_size_text: document.getElementById('edit-serving').value,
              calories: numberValue(document.getElementById('edit-cal').value),
              protein_g: numberValue(document.getElementById('edit-protein').value),
              carbs_g: numberValue(document.getElementById('edit-carbs').value),
              fat_g: numberValue(document.getElementById('edit-fat').value),
              ingredients_text: document.getElementById('edit-ingredients').value
            });
            setAnalysisResult(currentResult);
            mount.querySelector('#result-zone').innerHTML = resultCard(currentResult);
            closeModal();
            attachResultActions();
          }
        });
      };
    }
  };

  render();
};
