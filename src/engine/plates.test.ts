import { expect, test } from 'vitest';
import type { BarbellEquipment } from './types';
import { platesPerSide } from './plates';

const std: BarbellEquipment = {
  kind: 'barbell', barKg: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, pairs: 2 })),
};

test('52.5 is 15 + 1.25 per side', () =>
  expect(platesPerSide(std, 52.5)).toEqual({ achievable: true, perSideKg: [15, 1.25], nearestBelowKg: 52.5 }));
test('uses the fewest plates', () => expect(platesPerSide(std, 140).perSideKg).toEqual([25, 25, 10]));
test('empty bar', () => expect(platesPerSide(std, 20).perSideKg).toEqual([]));
test('unloadable target reports nearest below', () =>
  expect(platesPerSide(std, 21)).toEqual({ achievable: false, perSideKg: [], nearestBelowKg: 20 }));
test('limited inventory', () => {
  const tiny: BarbellEquipment = { kind: 'barbell', barKg: 20, plates: [{ kg: 20, pairs: 1 }, { kg: 10, pairs: 1 }] };
  expect(platesPerSide(tiny, 100)).toMatchObject({ achievable: false, nearestBelowKg: 80 });
});
test('ties prefer heavier plates first', () => {
  const eq: BarbellEquipment = { kind: 'barbell', barKg: 20, plates: [{ kg: 10, pairs: 1 }, { kg: 5, pairs: 2 }, { kg: 15, pairs: 1 }] };
  // per side 20: 15+5 or 10+5+5 → fewest plates wins: 15+5
  expect(platesPerSide(eq, 60).perSideKg).toEqual([15, 5]);
});
