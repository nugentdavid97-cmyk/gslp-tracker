import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { getMeta, logWeight, putSession } from '../../data/repo';
import type { Session } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import History from './History';
import Settings from './Settings';

const workout = (id: string, day: string): Session => ({
  id, templateId: 'A1', slot: 0, startedAt: `${day}T10:00:00.000Z`, finishedAt: `${day}T11:00:00.000Z`, status: 'finished',
  entries: [{ exerciseId: 'bench', weightKg: 60, sets: [{ targetReps: 5, reps: 5, amrap: false }] }],
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T15:00:00'));
  await resetDb(); await seedSettings();
  for (const [id, day] of [['a', '2026-12-07'], ['b', '2026-12-09'], ['c', '2026-12-11'], ['d', '2026-12-14'], ['e', '2026-12-21'], ['f', '2026-12-22'], ['g', '2026-12-23'], ['n', '2026-11-30']]) {
    await putSession(db, workout(id, day));
  }
  await logWeight(db, '2026-12-23', 80);
  await logWeight(db, '2026-12-20', 80.4);
});
afterEach(() => vi.useRealTimers());

const app = () => render(
  <MemoryRouter initialEntries={['/history']}>
    <Routes>
      <Route path="/history" element={<History />} />
      <Route path="/history/:id" element={<p>Editing workout</p>} />
    </Routes>
  </MemoryRouter>,
);

test('the calendar marks workout and weigh-in days; tapping a workout day opens it', async () => {
  app();
  const cal = await screen.findByRole('region', { name: 'Calendar' });
  expect(within(cal).getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
  expect(await within(cal).findByRole('button', { name: 'Wed 23 Dec: workout, weigh-in' })).toBeInTheDocument();
  expect(within(cal).getByText('Sun 20 Dec: weigh-in')).toHaveClass('visually-hidden');
  expect(within(cal).getByText('Thu 24 Dec')).toHaveClass('visually-hidden');
  expect(within(cal).getByRole('button', { name: 'Wed 23 Dec: workout, weigh-in' })).toHaveAttribute('aria-current', 'date');
  expect(within(cal).getByRole('button', { name: 'Next month' })).toBeDisabled();
  await userEvent.click(within(cal).getByRole('button', { name: 'Mon 21 Dec: workout' }));
  expect(await screen.findByText('Editing workout')).toBeInTheDocument();
});

test('months can be browsed back', async () => {
  app();
  const cal = await screen.findByRole('region', { name: 'Calendar' });
  await userEvent.click(within(cal).getByRole('button', { name: 'Previous month' }));
  expect(within(cal).getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
  expect(await within(cal).findByRole('button', { name: 'Mon 30 Nov: workout' })).toBeInTheDocument();
  expect(within(cal).getByRole('button', { name: 'Next month' })).toBeEnabled();
});

test('the streak counts weeks hitting the target, which is set in Settings', async () => {
  const { unmount } = app();
  const box = await screen.findByRole('region', { name: 'Streak' });
  expect(box).toHaveTextContent(/1 week in a row hitting 3 workouts/i);
  expect(box).toHaveTextContent(/this week: 3 of 3 · best: 1 week$/i);
  unmount();
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.selectOptions(await screen.findByLabelText('Workouts per week'), '1');
  await waitFor(async () => expect((await getMeta(db))?.weeklyTarget).toBe(1));
  document.body.innerHTML = '';
  app();
  expect(await screen.findByRole('region', { name: 'Streak' })).toHaveTextContent(/4 weeks in a row hitting 1 workoutThis/i);
});
