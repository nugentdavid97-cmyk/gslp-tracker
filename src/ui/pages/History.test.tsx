import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { putSession } from '../../data/repo';
import type { Session } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';
import History from './History';
import SessionEdit from './SessionEdit';

const benchSession = (id: string, day: string): Session => ({
  id, templateId: 'A1', slot: 0, startedAt: `2026-01-${day}T10:00:00.000Z`, finishedAt: `2026-01-${day}T11:00:00.000Z`,
  status: 'finished',
  entries: [{ exerciseId: 'bench', weightKg: 60, sets: [
    { targetReps: 5, reps: 5, amrap: false }, { targetReps: 5, reps: 5, amrap: false }, { targetReps: 5, reps: 5, amrap: true }] }],
});

beforeEach(async () => {
  await resetDb();
  await seedSettings();
  await putSession(db, benchSession('s1', '05'));
  await putSession(db, benchSession('s2', '07'));
});

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/history" element={<History />} />
      <Route path="/history/:id" element={<SessionEdit />} />
    </Routes>
  </MemoryRouter>,
);

test('lists finished sessions newest first with decisions', async () => {
  renderAt('/history');
  const items = await screen.findAllByRole('link', { name: /A1/ });
  expect(items).toHaveLength(2);
  expect(items[0]).toHaveAttribute('href', '/history/s2');
  expect(within(items[0]).getByText('↑ Bench press 62.5')).toBeInTheDocument();
});

test('editing a past session recalculates progression', async () => {
  renderAt('/history/s2');
  await userEvent.click(await screen.findByRole('button', { name: 'Set 3 (AMRAP)' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Decrease reps' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
  expect(await screen.findByText('↓ Bench press 52.5')).toBeInTheDocument();
  expect((await db.sessions.get('s2'))?.entries[0].sets[2].reps).toBe(4);
});

test('deleting a session removes it', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderAt('/history/s1');
  await userEvent.click(await screen.findByRole('button', { name: 'Delete workout' }));
  expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
  expect(await db.sessions.get('s1')).toBeUndefined();
});

test('a workout started one day and finished the next counts on the day it was finished', async () => {
  // Started Thu 8 Jan, left open, finished Fri 9 Jan.
  await putSession(db, { ...benchSession('s3', '08'), finishedAt: '2026-01-09T18:00:00.000Z' });
  const { unmount } = renderAt('/');
  expect(await screen.findByText('Fri 9 Jan')).toBeInTheDocument();
  unmount();
  renderAt('/history');
  expect(await screen.findByRole('heading', { name: 'Fri 9 Jan' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Thu 8 Jan' })).not.toBeInTheDocument();
});

test('the engine dates a finished workout by when it was finished', async () => {
  const { workoutDate } = await import('../../engine');
  expect(workoutDate({ ...benchSession('x', '08'), finishedAt: '2026-01-09T18:00:00.000Z' })).toBe('2026-01-09T18:00:00.000Z');
  expect(workoutDate({ startedAt: '2026-01-08T10:00:00.000Z', finishedAt: null })).toBe('2026-01-08T10:00:00.000Z');
});
