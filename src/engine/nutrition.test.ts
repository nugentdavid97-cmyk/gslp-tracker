import { expect, test } from 'vitest';
import { ageOn, bmr, dayTotals, defaultProfile, entryNutrition, makeEntry, targets, type Food, type Profile } from './nutrition';

const ref: Profile = { ...defaultProfile(), sex: 'male', dob: '2001-06-01', heightCm: 182.9, activity: 'light' };

test('age counts whole years either side of a birthday', () => {
  expect(ageOn('2001-02-10', '2027-02-09')).toBe(25);
  expect(ageOn('2001-02-10', '2027-02-10')).toBe(26);
});

test('Mifflin-St Jeor BMR', () => {
  expect(bmr({ sex: 'male', kg: 140, cm: 182.9, age: 25 })).toBeCloseTo(2423.125);
  expect(bmr({ sex: 'female', kg: 70, cm: 165, age: 30 })).toBeCloseTo(700 + 1031.25 - 150 - 161);
});

test('reference case targets', () => {
  expect(defaultProfile()).toMatchObject({ rateKgPerWeek: 0.5, proteinPerKg: 1.2 });
  expect(targets(ref, 140, '2026-12-18')).toEqual({ bmr: 2423, maintenance: 3332, calories: 2780, protein: 170, adjusted: false, capped: false });
});

test('calories never go below BMR', () => {
  expect(targets({ ...ref, rateKgPerWeek: 5 }, 140, '2026-12-18')?.calories).toBe(2420);
});

test('incomplete profile or no weight gives null', () => {
  expect(targets(defaultProfile(), 140, '2026-12-18')).toBeNull();
  expect(targets({ ...ref, activity: undefined }, 140, '2026-12-18')).toBeNull();
  expect(targets(ref, null, '2026-12-18')).toBeNull();
});

const oats: Food = { id: 'f1', name: 'Oats', basis: 'per100g', kcal: 120, protein: 4.27, carbs: 20, fat: null, source: 'custom', updatedAt: 'x' };
const bar: Food = { id: 'f2', name: 'Bar', basis: 'perServing', kcal: 95, protein: 10, carbs: null, fat: null, servingLabel: '1 bar', source: 'custom', updatedAt: 'x' };

test('nutrition per 100 g and per serving', () => {
  expect(entryNutrition(oats, { grams: 150 })).toEqual({ kcal: 180, protein: 6.4, carbs: 30, fat: null });
  expect(entryNutrition(bar, { servings: 2 })).toEqual({ kcal: 190, protein: 20, carbs: null, fat: null });
});

test('entries keep a snapshot and day totals sum per meal', () => {
  const a = makeEntry(oats, { grams: 150 }, '2026-01-05', 'breakfast', 'e1', 'now');
  expect(a).toMatchObject({ id: 'e1', date: '2026-01-05', meal: 'breakfast', name: 'Oats', foodId: 'f1', kcal: 180, protein: 6.4, createdAt: 'now' });
  const b = makeEntry(bar, { servings: 1 }, '2026-01-05', 'snacks', 'e2', 'now');
  const c = makeEntry(bar, { servings: 2 }, '2026-01-05', 'snacks', 'e3', 'now');
  const t = dayTotals([a, b, c]);
  expect(t.kcal).toBe(465);
  expect(t.protein).toBe(36.4);
  expect(t.byMeal.snacks).toEqual({ kcal: 285, protein: 30 });
  expect(t.byMeal.lunch).toEqual({ kcal: 0, protein: 0 });
});

test('rescaling an entry uses its own snapshot, not the food', async () => {
  const { rescaleEntry } = await import('./nutrition');
  const e = makeEntry(oats, { grams: 150 }, '2026-01-05', 'breakfast', 'e1', 'now');
  expect(rescaleEntry(e, { grams: 300 })).toMatchObject({ amount: { grams: 300 }, kcal: 360, protein: 12.8, carbs: 60, fat: null });
  const { per: _p, ...noPer } = e; // quick-add entries and pre-update entries have no per-unit values
  const q = { ...noPer, amount: { servings: 1 }, kcal: 500, protein: 30 };
  expect(rescaleEntry(q, { servings: 0.5 })).toMatchObject({ kcal: 250, protein: 15 });
  expect(rescaleEntry({ ...noPer, amount: { grams: 0 } }, { grams: 100 })).toMatchObject({ kcal: 180 }); // unchanged: no base to scale from
  expect(rescaleEntry({ ...e, amount: { grams: 0 } }, { grams: 100 })).toMatchObject({ kcal: 120 }); // per-gram values still work
});

test('resizing a tiny entry stays accurate (rescales from unrounded values)', async () => {
  const { rescaleEntry } = await import('./nutrition');
  const chicken: Food = { id: 'c', name: 'Chicken', basis: 'per100g', kcal: 165, protein: 31, carbs: null, fat: 3.6, source: 'custom', updatedAt: 'x' };
  const tiny = makeEntry(chicken, { grams: 1 }, '2026-01-05', 'lunch', 'e1', 'now');
  expect(tiny).toMatchObject({ kcal: 2, protein: 0.3 });
  expect(rescaleEntry(tiny, { grams: 200 })).toMatchObject({ kcal: 330, protein: 62, fat: 7.2 });
  // and repeated edits don't drift
  expect(rescaleEntry(rescaleEntry(tiny, { grams: 7 }), { grams: 200 })).toMatchObject({ kcal: 330, protein: 62 });
});

test('targets say when calories were capped at BMR', () => {
  expect(targets(ref, 140, '2026-12-18')?.capped).toBe(false);
  expect(targets({ ...ref, rateKgPerWeek: 5 }, 140, '2026-12-18')?.capped).toBe(true);
  // A BMR just under a round ten (1784.96) still reports the cap
  const small: Profile = { ...ref, sex: 'female', heightCm: 160, dob: '1990-01-01' };
  const t = targets({ ...small, rateKgPerWeek: 5 }, 81.8, '2026-12-18');
  expect(t?.capped).toBe(true);
});

test('asPrepared swaps in the prepared values and says so in the name', async () => {
  const { asPrepared } = await import('./nutrition');
  const pasta = { id: 'p', name: 'Fusilli', basis: 'per100g' as const, kcal: 357, protein: 12, carbs: 71, fat: 1.5,
    prepared: { kcal: 158, protein: 5.8, carbs: null, fat: 0.9 }, source: 'off' as const, updatedAt: '' };
  const p = asPrepared(pasta);
  expect(p).toMatchObject({ id: 'p', name: 'Fusilli (prepared)', kcal: 158, protein: 5.8, carbs: null, fat: 0.9 });
  expect(p).not.toHaveProperty('prepared');
});

test('an accepted adjusted target replaces the formula calories while the weekly rate is unchanged', async () => {
  const { targets, defaultProfile } = await import('./nutrition');
  const p = { ...defaultProfile(), sex: 'male' as const, dob: '1990-01-01', heightCm: 180, activity: 'light' as const };
  const formula = targets(p, 90, '2026-12-22')!;
  expect(formula.adjusted).toBe(false);
  const adj = targets({ ...p, kcalTarget: { kcal: 2080, on: '2026-12-20', rate: 0.5 } }, 90, '2026-12-22')!;
  expect(adj).toMatchObject({ calories: 2080, adjusted: true, protein: formula.protein });
  expect(targets({ ...p, rateKgPerWeek: 0.25, kcalTarget: { kcal: 2080, on: '2026-12-20', rate: 0.5 } }, 90, '2026-12-22')).toMatchObject({ adjusted: false });
});
