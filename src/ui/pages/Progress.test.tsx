import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { putSession } from '../../data/repo';
import type { Session } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Progress from './Progress';

const bench = (id: string, day: string, kg: number, last: number): Session => ({
  id, templateId: 'A1', slot: 0, startedAt: `2026-01-${day}T10:00:00.000Z`, finishedAt: `2026-01-${day}T11:00:00.000Z`,
  status: 'finished',
  entries: [{ exerciseId: 'bench', weightKg: kg, sets: [
    { targetReps: 5, reps: 5, amrap: false }, { targetReps: 5, reps: 5, amrap: false }, { targetReps: 5, reps: last, amrap: true }] }],
});

beforeEach(async () => {
  await resetDb();
  await seedSettings();
  await putSession(db, bench('a', '05', 60, 5));
  await putSession(db, bench('b', '07', 62.5, 5));
  await putSession(db, bench('c', '09', 65, 7));
});

const renderPage = () => render(<MemoryRouter><Progress /></MemoryRouter>);

test('bench shows its PRs (lifts follow the Bodyweight chip)', async () => {
  renderPage();
  expect(await screen.findByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Bodyweight' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(await screen.findByRole('button', { name: 'Bench press' }));
  await waitFor(() => expect(screen.getByRole('group', { name: 'Heaviest' })).toHaveTextContent('65 kg'));
  expect(screen.getByRole('group', { name: 'Best estimated 1RM' })).toHaveTextContent('65 × 7');
  const table = screen.getByRole('table', { name: 'Most reps at each weight' });
  expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 3 weights
});

test('a lift with no history shows the empty state', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Squat' }));
  expect(screen.getAllByText('Log a couple of workouts to see your progress').length).toBeGreaterThan(0);
  expect(screen.getByRole('group', { name: 'Heaviest' })).toHaveTextContent('—');
});

test('accessories have no estimated 1RM section', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Incline dumbbell curl' }));
  expect(screen.queryByRole('heading', { name: 'Estimated 1RM' })).toBeNull();
  expect(screen.queryByRole('group', { name: 'Best estimated 1RM' })).toBeNull();
});

test('bodyweight shows the trend and how it has changed', async () => {
  const { logWeight } = await import('../../data/repo');
  for (let d = 1; d <= 10; d++) await logWeight(db, `2026-02-${String(d).padStart(2, '0')}`, 141 - d * 0.2);
  renderPage();
  expect(await screen.findByRole('button', { name: 'Bodyweight' })).toHaveAttribute('aria-pressed', 'true');
  await waitFor(() => expect(screen.getByRole('group', { name: 'Latest trend' })).toHaveTextContent('140.1 kg'));
  expect(screen.getByRole('group', { name: 'Last 7 days' })).toHaveTextContent('−0.6 kg');
  expect(screen.getByRole('group', { name: 'Since first weigh-in' })).toHaveTextContent('−0.7 kg');
  expect(screen.getByRole('img', { name: /Bodyweight/ })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Estimated 1RM' })).toBeNull();
});
