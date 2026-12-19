import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePlan, localFallbackPlan } from '../src/lib/mealPlan.js';

const foods = new Map([
  ['a', { id: 'a', tags: ['lunch'], calories: 120, protein_g: 15 }],
  ['b', { id: 'b', tags: ['snack'], calories: 80, protein_g: 8 }]
]);

const plan = () => ({
  meals: ['Lunch', 'Dinner', 'Snack', 'Breakfast'].map((meal_name) => ({
    meal_name, items: [{ food_id: 'a', servings: 0.5 }]
  })),
  totals: { calories: 999 },
  missing_foods_suggestions: ['b', 'nonexistent']
});

test('orders slots and computes totals from library portions, ignoring worker totals', () => {
  const example = plan();
  example.meals[0].items.push({ food_id: 'b', servings: 1.25 });
  const prepared = preparePlan(example, foods, '3m1s');
  assert.equal(prepared.meals[0].meal_name, 'Breakfast');
  assert.equal(prepared.totals.calories, 340);
  assert.equal(prepared.totals.protein_g, 40);
  assert.deepEqual(prepared.missing_foods_suggestions, ['b']);
});

test('rejects missing or duplicate slots and unknown foods', () => {
  assert.throws(() => preparePlan({ error: 'bad response' }, foods));
  const duplicate = plan();
  duplicate.meals[0].meal_name = 'Breakfast';
  assert.throws(() => preparePlan(duplicate, foods));
  assert.throws(() => preparePlan(plan(), new Map()));
});

test('rejects invalid quantities', () => {
  for (const invalid of [null, 0, -1, Infinity, NaN, '2']) {
    const example = plan();
    example.meals[0].items[0].servings = invalid;
    assert.throws(() => preparePlan(example, foods));
  }
});

test('local two-snack template fills the second slot with a snack', () => {
  assert.equal(localFallbackPlan(foods, '3m1s').meals[1].items[0].food_id, 'a');
  assert.equal(localFallbackPlan(foods, '2m2s').meals[1].items[0].food_id, 'b');
});
