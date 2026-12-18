import { expect, test } from 'vitest';
import { localDate, shiftDate } from './format';

test('localDate uses the local calendar day, even just before midnight', () => {
  expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  expect(localDate(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
});

test('shiftDate moves by whole days across month ends', () => {
  expect(shiftDate('2026-01-31', 1)).toBe('2026-02-01');
  expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
});
