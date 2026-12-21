import { expect, test } from 'vitest';
import { adaptiveTarget, shiftDay, type AdaptiveInput } from './adaptive';

const today = '2026-12-22';
const days = (n: number, kcal: number) => Array.from({ length: n }, (_, i) => ({ date: shiftDay(today, -1 - i), kcal }));
// Daily weigh-ins falling a steady 0.04 kg a day (0.28 kg a week).
const weighIns = (n: number, perDay = -0.04, every = 1) =>
  Array.from({ length: n }, (_, i) => ({ date: shiftDay(today, -1 - i * every), kg: 90 - perDay * i * every }));
const base: AdaptiveInput = { days: days(21, 2300), weighIns: weighIns(21), today, rateKgPerWeek: 0.5, bmr: 1800, current: 2350 };

test('works out real maintenance from intake and the slope of your weigh-ins', () => {
  // 2300 + 0.04 × 7700 = 2608; minus 0.5 × 7700 / 7 = 550 → 2058 → 2060
  expect(adaptiveTarget(base)).toEqual({ maintenance: 2608, calories: 2060, loggedDays: 21 });
});

test('uses the real rate of change, not a lagging average (a steady loss is fully counted)', () => {
  expect(adaptiveTarget({ ...base, weighIns: weighIns(7, -0.04, 3) })?.maintenance).toBe(2608);
});

test('needs at least 14 complete days of food logs', () => {
  expect(adaptiveTarget({ ...base, days: days(13, 2300) })).toBeNull();
  expect(adaptiveTarget({ ...base, days: days(14, 2300) })).not.toBeNull();
});

test('days logged at under half the current target are skipped as incomplete', () => {
  const partial = [...days(14, 2300), { date: shiftDay(today, -15), kcal: 600 }, { date: shiftDay(today, -16), kcal: 1000 }];
  expect(adaptiveTarget({ ...base, days: partial })?.loggedDays).toBe(14);
});

test('today and anything older than 3 weeks are ignored, for food and weight', () => {
  const withOld = [{ date: today, kcal: 500 }, ...days(21, 2300), { date: shiftDay(today, -30), kcal: 9000 }];
  const oldWeights = [{ date: today, kg: 50 }, ...weighIns(21), { date: shiftDay(today, -40), kg: 150 }];
  expect(adaptiveTarget({ ...base, days: withOld, weighIns: oldWeights })).toEqual({ maintenance: 2608, calories: 2060, loggedDays: 21 });
});

test('needs at least 6 weigh-ins over at least 14 days, the last one recent', () => {
  expect(adaptiveTarget({ ...base, weighIns: weighIns(5, -0.04, 4) })).toBeNull();
  expect(adaptiveTarget({ ...base, weighIns: weighIns(10) })).toBeNull();
  const stale = weighIns(21).map((w) => ({ ...w, date: shiftDay(w.date, -6) })).filter((w) => w.date >= shiftDay(today, -21));
  expect(adaptiveTarget({ ...base, weighIns: stale })).toBeNull();
});

test('never suggests below your resting burn', () => {
  expect(adaptiveTarget({ ...base, days: days(21, 1500), bmr: 1800 })?.calories).toBe(1800);
});

test('rounds the target to the nearest 10', () => {
  expect(adaptiveTarget({ ...base, days: days(21, 2324) })?.calories).toBe(2080);
  expect(adaptiveTarget({ ...base, days: days(21, 2328) })?.calories).toBe(2090);
});
