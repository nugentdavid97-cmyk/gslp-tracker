import { expect, test } from 'vitest';
import { recipeFood, recipeTotals, type Recipe } from './recipes';
import type { MealItem } from './nutrition';

const item = (name: string, kcal: number, protein: number, carbs: number | null = 10, fat: number | null = 5): MealItem =>
  ({ name, amount: { grams: 100 }, kcal, protein, carbs, fat });

test('totals add up every ingredient; an unknown carb or fat makes the total unknown', () => {
  expect(recipeTotals([item('mince', 250, 26, 0, 15), item('rice', 360, 7, 80, 1)])).toEqual({ kcal: 610, protein: 33, carbs: 80, fat: 16 });
  expect(recipeTotals([item('a', 100, 1, null, 2), item('b', 100, 1, 3, 2)])).toEqual({ kcal: 200, protein: 2, carbs: null, fat: 4 });
  expect(recipeTotals([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
});

test('a recipe becomes a per-100 g food of the cooked dish', () => {
  const r: Recipe = { id: 'r1', name: 'Chilli', items: [item('mince', 1250, 130.4, 0, 75), item('beans', 500, 30, 60, 3.3)], cookedG: 2000, foodId: 'f1', updatedAt: 'x' };
  expect(recipeFood(r, '2026-12-19T10:00:00Z')).toEqual({
    id: 'f1', name: 'Chilli', basis: 'per100g', kcal: 88, protein: 8, carbs: 3, fat: 3.9,
    source: 'recipe', recipeId: 'r1', updatedAt: '2026-12-19T10:00:00Z',
  });
});
