import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import LineChart, { niceTicks } from './LineChart';

const day = (d: number) => Date.UTC(2026, 0, d);

test('niceTicks covers the range with round values', () => {
  const t = niceTicks(52.5, 80);
  expect(t[0]).toBeLessThanOrEqual(52.5);
  expect(t.at(-1)).toBeGreaterThanOrEqual(80);
  expect(t.length).toBeGreaterThanOrEqual(3);
  expect(t.length).toBeLessThanOrEqual(7);
  const step = t[1] - t[0];
  expect([1, 2, 2.5, 5, 10, 20, 25, 50].includes(step)).toBe(true);
  for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeCloseTo(step);
});

test('niceTicks widens a flat range', () => {
  const t = niceTicks(60, 60);
  expect(t.length).toBeGreaterThanOrEqual(2);
  expect(t[0]).toBeLessThan(60);
  expect(t.at(-1)).toBeGreaterThan(60);
});

test('fewer than two points shows the empty state', () => {
  render(<LineChart label="Working weight" unit="kg" points={[{ x: day(5), y: 60 }]} />);
  expect(screen.getByText('Log a couple of workouts to see your progress')).toBeInTheDocument();
});

test('draws a line, labels the latest value and marks deloads', () => {
  const { container } = render(
    <LineChart label="Working weight" unit="kg" points={[{ x: day(5), y: 60 }, { x: day(7), y: 65, marker: true }, { x: day(9), y: 62.5 }]} />,
  );
  expect(container.querySelectorAll('path.series-line')).toHaveLength(1);
  expect(container.querySelector('.end-label')?.textContent).toBe('62.5 kg');
  expect(container.querySelectorAll('[data-marker="true"]')).toHaveLength(1);
});

test('a flat series still draws', () => {
  const { container } = render(<LineChart label="w" unit="kg" points={[{ x: day(5), y: 60 }, { x: day(7), y: 60 }]} />);
  const d = container.querySelector('path.series-line')?.getAttribute('d') ?? '';
  expect(d).not.toMatch(/NaN|Infinity/);
});

test('has a table view of the data', () => {
  render(<LineChart label="Working weight" unit="kg" points={[{ x: day(5), y: 60 }, { x: day(7), y: 62.5 }]} />);
  fireEvent.click(screen.getByText('Show data'));
  expect(screen.getByRole('table', { name: 'Working weight' })).toBeInTheDocument();
  expect(screen.getAllByRole('row')).toHaveLength(3);
});

test('with a trend, weigh-ins are dots, the trend is the line, and there is a legend', async () => {
  const { render: r, screen: s, within: w } = await import('@testing-library/react');
  const pts = [140, 141, 139.5].map((y, i) => ({ x: Date.UTC(2026, 0, i + 1), y }));
  const { container } = r(<LineChart points={pts} trend={[140, 140.1, 140]} label="Bodyweight" unit="kg" />);
  expect(container.querySelectorAll('circle.raw-dot')).toHaveLength(3);
  expect(container.querySelectorAll('path.series-line')).toHaveLength(1);
  const legend = s.getByRole('list', { name: 'Legend' });
  expect(legend).toHaveTextContent('Weigh-in');
  expect(legend).toHaveTextContent('Trend');
  expect(container.querySelector('.end-label')?.textContent).toBe('140 kg');
  const table = s.getByRole('table', { name: 'Bodyweight' });
  expect(w(table).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Date', 'Weigh-in', 'Trend']);
});

test('a custom empty message is shown', async () => {
  const { render: r, screen: s } = await import('@testing-library/react');
  r(<LineChart points={[]} label="Bodyweight" unit="kg" emptyText="Weigh in on a couple of days to see your trend" />);
  expect(s.getByText('Weigh in on a couple of days to see your trend')).toBeInTheDocument();
});
