import { expect, test } from 'vitest';
import { adjust, remainingSec, startTimer } from './timer';

test('counts down from the start time', () => {
  expect(remainingSec(startTimer(0, 150), 1_000)).toBe(149);
  expect(remainingSec(startTimer(0, 150), 0)).toBe(150);
});
test('never negative', () => expect(remainingSec(startTimer(0, 150), 200_000)).toBe(0));
test('adjust never ends before now', () => expect(adjust(startTimer(0, 150), -300, 10_000).endsAtMs).toBe(10_000));
test('adjust adds time', () => expect(adjust(startTimer(0, 150), 30, 10_000)).toEqual({ endsAtMs: 180_000, totalSec: 180 }));
