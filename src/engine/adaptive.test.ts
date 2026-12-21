import { expect, test } from 'vitest';
import { adaptiveTarget, type AdaptiveInput } from './adaptive';
import { shiftDay } from './adaptive';

const today = '2026-12-22';
const days = (n: number, kcal: number) => Array.from({ length: n }, (_, i) => ({ date: shiftDay(today, -1 - i), kcal }));
// Trend falls 0.8 kg over the 20 days between the first and last weigh-in.
const trend = [
  { date: shiftDay(today, -21), kg: 90, trendKg: 90 },
  { date: shiftDay(today, -11), kg: 89.5, trendKg: 89.6 },
  { date: shiftDay(today, -1), kg: 89, trendKg: 89.2 },
];
const base: AdaptiveInput = { days: days(21, 2300), trend, today, rateKgPerWeek: 0.5, bmr: 1800, current: 2350 };

test('works out real maintenance from intake and the weight trend, then the target from it', () => {
  // 2300 + 0.8 × 7700 / 20 = 2608; minus 0.5 × 7700 / 7 = 550 → 2058 → 2060
  expect(adaptiveTarget(base)).toEqual({ maintenance: 2608, calories: 2060, loggedDays: 21 });
});

test('needs at least 14 complete days of food logs', () => {
  expect(adaptiveTarget({ ...base, days: days(13, 2300) })).toBeNull();
  expect(adaptiveTarget({ ...base, days: days(14, 2300) })).not.toBeNull();
});

test('days logged at under half the current target are skipped as incomplete', () => {
  const partial = [...days(14, 2300), { date: shiftDay(today, -15), kcal: 600 }, { date: shiftDay(today, -16), kcal: 1000 }];
  expect(adaptiveTarget({ ...base, days: partial })?.loggedDays).toBe(14);
});

test('today and anything older than 3 weeks are ignored', () => {
  const withOld = [{ date: today, kcal: 500 }, ...days(21, 2300), { date: shiftDay(today, -30), kcal: 9000 }];
  expect(adaptiveTarget({ ...base, days: withOld })).toEqual({ maintenance: 2608, calories: 2060, loggedDays: 21 });
});

test('needs a weight trend spanning at least 14 days and recent weigh-ins', () => {
  expect(adaptiveTarget({ ...base, trend: trend.slice(1) })).toBeNull();
  expect(adaptiveTarget({ ...base, trend: trend.slice(0, 2).map((t) => ({ ...t })) })).toBeNull();
  const stale = trend.map((t) => ({ ...t, date: shiftDay(t.date, -6) }));
  expect(adaptiveTarget({ ...base, trend: stale })).toBeNull();
});

test('never suggests below your resting burn', () => {
  expect(adaptiveTarget({ ...base, days: days(21, 1500), bmr: 1800 })?.calories).toBe(1800);
});

test('rounds the target to the nearest 10', () => {
  expect(adaptiveTarget({ ...base, days: days(21, 2324) })?.calories).toBe(2080);
  expect(adaptiveTarget({ ...base, days: days(21, 2328) })?.calories).toBe(2090);
});
