import { expect, test } from 'vitest';
import type { BarbellEquipment, FixedEquipment } from './types';
import { ceilToLoadable, floorToLoadable, loadableWeights, nextAbove, rangeKg } from './weights';

const std: BarbellEquipment = {
  kind: 'barbell', barKg: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, pairs: 2 })),
};

test('deload example rounds down', () => expect(floorToLoadable(std, 60 * 0.9)).toBe(52.5));
test('47.5 deload is exact', () => expect(floorToLoadable(std, 47.5 * 0.9)).toBe(42.5));
test('never below bar', () => expect(floorToLoadable(std, 18)).toBe(20));
test('increase rounds up', () => expect(ceilToLoadable(std, 61.25)).toBe(62.5));
test('above inventory clamps', () =>
  expect(ceilToLoadable({ kind: 'barbell', barKg: 20, plates: [{ kg: 20, pairs: 1 }] }, 100)).toBe(60));
test('fractional plates', () =>
  expect(ceilToLoadable({ ...std, plates: [...std.plates, { kg: 0.5, pairs: 1 }] }, 61)).toBe(61));
test('repeated 1.25 steps stay exact', () => {
  const micro: BarbellEquipment = { ...std, plates: [...std.plates, { kg: 0.625, pairs: 1 }] };
  let w = 50;
  for (let i = 0; i < 8; i++) w = ceilToLoadable(micro, w + 1.25);
  expect(w).toBe(60);
});
test('fixed: dumbbells', () => {
  const db: FixedEquipment = { kind: 'fixed', weightsKg: rangeKg(2, 50, 2) };
  expect(nextAbove(db, 12)).toBe(14);
  expect(nextAbove(db, 50)).toBe(50);
  expect(floorToLoadable(db, 13)).toBe(12);
});
test('rangeKg', () => expect(rangeKg(2.5, 10, 2.5)).toEqual([2.5, 5, 7.5, 10]));
test('loadable barbell weights are ascending and start at the bar', () => {
  const w = loadableWeights({ kind: 'barbell', barKg: 20, plates: [{ kg: 10, pairs: 1 }, { kg: 5, pairs: 1 }] });
  expect(w).toEqual([20, 30, 40, 50]);
});
