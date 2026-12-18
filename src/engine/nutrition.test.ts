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
  expect(targets(ref, 140, '2026-12-18')).toEqual({ bmr: 2423, maintenance: 3332, calories: 2780, protein: 170 });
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
