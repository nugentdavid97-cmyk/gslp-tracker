import { expect, test } from 'vitest';
import { monthGrid, weekStart, weeklyStreak } from './streak';

test('weeks start on Monday', () => {
  expect(weekStart('2026-12-21')).toBe('2026-12-21'); // Monday
  expect(weekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
  expect(weekStart('2026-03-29')).toBe('2026-03-23'); // clocks go forward that Sunday
  expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across a year
});

// Weeks starting Mon 30 Nov, 7 Dec, 14 Dec, 21 Dec 2026.
const days = ['2026-11-30', '2026-12-02', '2026-12-04', // 3
  '2026-12-07', '2026-12-09', '2026-12-11', // 3
  '2026-12-14', '2026-12-16', // 2
  '2026-12-21', '2026-12-22', '2026-12-23']; // 3

test('counts weeks in a row with at least the target number of workouts', () => {
  expect(weeklyStreak(days, '2026-12-23', 3)).toEqual({ current: 1, best: 2, thisWeek: 3 });
  expect(weeklyStreak(days, '2026-12-23', 2)).toEqual({ current: 4, best: 4, thisWeek: 3 });
});

test('two workouts on one day both count', () => {
  expect(weeklyStreak(['2026-12-21', '2026-12-21', '2026-12-23'], '2026-12-23', 3).thisWeek).toBe(3);
});

test('the current week never breaks the streak before it is over', () => {
  const upToLastWeek = days.slice(0, 6);
  expect(weeklyStreak([...upToLastWeek, '2026-12-14'], '2026-12-15', 3)).toEqual({ current: 2, best: 2, thisWeek: 1 });
  expect(weeklyStreak(upToLastWeek, '2026-12-21', 3)).toEqual({ current: 0, best: 2, thisWeek: 0 });
  expect(weeklyStreak([], '2026-12-21', 3)).toEqual({ current: 0, best: 0, thisWeek: 0 });
});

test('a month grid has Monday-first weeks with blanks around the month', () => {
  const nov = monthGrid(2026, 10); // November 2026 starts on a Sunday
  expect(nov[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
  expect(nov.at(-1)).toEqual(['2026-11-30', null, null, null, null, null, null]);
  expect(nov).toHaveLength(6);
  const feb = monthGrid(2028, 1); // leap year
  expect(feb.flat().filter(Boolean)).toHaveLength(29);
  expect(feb[0][1]).toBe('2028-02-01'); // a Tuesday
});
