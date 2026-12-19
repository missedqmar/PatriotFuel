import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_CONFIG } from '../src/config.js';
import { parseInputToAnalysis, quickLocalParse, updateAnalysis } from '../src/lib/parse.js';
import { detectProteinSources } from '../src/lib/scoring.js';
import { escapeHtml } from '../src/ui/escapeHtml.js';

test('distinguishes a missing nutrient from zero and reads decimals', () => {
  const parsed = quickLocalParse('Sample\nTotal Fat 0g\nTotal Carbohydrate: 4.5 g');
  assert.equal(parsed.fat_g, 0);
  assert.equal(parsed.carbs_g, 4.5);
  assert.equal(parsed.protein_g, null);
});

test('ingredient order takes priority over product name, including after an edit', async () => {
  const label = await parseInputToAnalysis('Whey isolate blend\nIngredients: Collagen, whey isolate');
  assert.equal(label.primarySource, 'collagen');
  const edited = updateAnalysis(label, { ingredients_text: 'Whey protein isolate' });
  assert.deepEqual(edited.detectedSources, ['whey isolate']);
  assert.equal(edited.quality_score, 100);
  assert.ok(edited.quality_score > label.quality_score);
});

test('editing calories keeps sources detected only in the pasted text', async () => {
  const label = await parseInputToAnalysis('Shake\nProtein 24g\nWhey protein isolate');
  const edited = updateAnalysis(label, { calories: 120 });
  assert.equal(edited.calories, 120);
  assert.equal(edited.primarySource, 'whey isolate');
  assert.equal(edited.quality_score, label.quality_score);
});

test('matches whole source words, including plurals', () => {
  const source = detectProteinSources({ ingredientsText: 'Peanuts, peach, eggplant, barcode, price' });
  assert.deepEqual(source.detectedSources, []);
  assert.deepEqual(detectProteinSources({ ingredientsText: 'Eggs, peas' }).detectedSources, ['whole egg', 'pea']);
});

test('an incomplete label stays local without a configured worker', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request'); });
  const result = await parseInputToAnalysis('Pea isolate\nProtein 20g');
  assert.equal(result.primarySource, 'pea');
  assert.equal(network.mock.callCount(), 0);
});

test('partial worker output preserves known fields and ignores malformed values', async (t) => {
  APP_CONFIG.workerBaseUrl = 'https://example.invalid';
  t.after(() => { APP_CONFIG.workerBaseUrl = ''; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    protein_g: null, calories: 110, fat_g: -4, name_guess: [], ingredients_text: 12, parse_confidence: 'Maybe'
  }));
  const result = await parseInputToAnalysis('Pea isolate\nProtein 20g');
  assert.equal(result.protein_g, 20);
  assert.equal(result.calories, 110);
  assert.equal(result.fat_g, null);
  assert.equal(result.name_guess, 'Pea isolate');
  assert.equal(result.parse_confidence, 'Low');
});

test('food names round-trip as literal text in quoted attributes and cards', () => {
  assert.equal(escapeHtml('M&M "bar" <sample>'), 'M&amp;M &quot;bar&quot; &lt;sample&gt;');
});
