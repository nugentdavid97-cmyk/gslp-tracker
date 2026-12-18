import { expect, test } from 'vitest';
import { latestTrendKg, trendSeries } from './body';

test('trend is an exponentially smoothed average (alpha 0.1), sorted by date', () => {
  const t = trendSeries([{ date: '2026-01-03', kg: 101 }, { date: '2026-01-01', kg: 100 }, { date: '2026-01-02', kg: 102 }]);
  expect(t.map((p) => p.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  expect(t.map((p) => p.trendKg)).toEqual([100, 100.2, 100.3]);
  expect(t.map((p) => p.kg)).toEqual([100, 102, 101]);
});

test('latest trend is null with no weigh-ins', () => {
  expect(latestTrendKg([])).toBeNull();
  expect(latestTrendKg([{ date: '2026-01-01', kg: 140 }, { date: '2026-01-02', kg: 139 }])).toBe(139.9);
});
