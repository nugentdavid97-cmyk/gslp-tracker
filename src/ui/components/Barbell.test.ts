import { expect, test } from 'vitest';
import { BAR_VIEW_W, plateRects } from './Barbell';

test('heaviest plate sits next to the collar, outside it', () => {
  const r = plateRects([25, 15]);
  const centre = BAR_VIEW_W / 2;
  const right = r.filter((p) => p.x > centre);
  expect(right[0].kg).toBe(25);
  expect(right[0].x).toBeLessThan(right[1].x);
  expect(right[0].x).toBeGreaterThan(centre + 40); // plates live on the sleeve, not mid-bar
});

test('many plates still fit inside the drawing', () => {
  const r = plateRects([25, 25, 20, 20, 15, 10, 5, 2.5, 1.25]);
  for (const p of r) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x + p.w).toBeLessThanOrEqual(BAR_VIEW_W);
  }
});
