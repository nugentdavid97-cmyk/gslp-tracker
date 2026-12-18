import { expect, test } from 'vitest';
import { toG, toKg } from './grams';

test('toG converts kg to integer grams', () => {
  expect(toG(52.5)).toBe(52500);
  expect(toG(0.1 + 0.2)).toBe(300);
});

test('toKg round-trips multiples of 1.25 exactly', () => {
  expect(toKg(toG(1.25) * 3)).toBe(3.75);
});
