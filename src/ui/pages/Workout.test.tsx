import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { putSession } from '../../data/repo';
import { deriveState, prescribe } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Workout from './Workout';

beforeEach(async () => {
  await resetDb();
  localStorage.clear();
  const s = await seedSettings();
  await putSession(db, prescribe(s, deriveState(s, [], []).state, 0, '2026-01-05T10:00:00.000Z', 'w1'));
});

const renderPage = () => render(
  <MemoryRouter initialEntries={['/workout']}>
    <Routes>
      <Route path="/workout" element={<Workout />} />
      <Route path="/" element={<h1>Home page</h1>} />
    </Routes>
  </MemoryRouter>,
);
const card = async (name: string) => (await screen.findByRole('heading', { name })).closest('section') as HTMLElement;
const session = () => db.sessions.get('w1');

test('tapping a set logs target reps and starts the rest timer', async () => {
  renderPage();
  await userEvent.click(within(await card('Bench press')).getByRole('button', { name: 'Set 1' }));
  await expect.poll(async () => (await session())?.entries[0].sets[0].reps).toBe(5);
  expect(await screen.findByText('2:30')).toBeInTheDocument();
});

test('AMRAP set asks for reps', async () => {
  renderPage();
  await userEvent.click(within(await card('Bench press')).getByRole('button', { name: 'Set 3 (AMRAP)' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Increase reps' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await expect.poll(async () => (await session())?.entries[0].sets[2].reps).toBe(6);
});

test('resumes where it was after being closed', async () => {
  const first = renderPage();
  await userEvent.click(within(await card('Squat')).getByRole('button', { name: 'Set 1' }));
  await expect.poll(async () => (await session())?.entries[2].sets[0].reps).toBe(5);
  first.unmount();
  renderPage();
  expect(within(await card('Squat')).getByRole('button', { name: 'Set 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/rest/i)).toBeInTheDocument(); // timer survived
});

test('editing the weight persists it', async () => {
  renderPage();
  await userEvent.click(within(await card('Bench press')).getByRole('button', { name: 'Edit Bench press weight' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Decrease weight' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Decrease weight' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await expect.poll(async () => (await session())?.entries[0].weightKg).toBe(55);
});

test('finish marks the session finished and progression follows', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderPage();
  const squat = await card('Squat');
  for (const n of ['Set 1', 'Set 2']) {
    await userEvent.click(within(squat).getByRole('button', { name: n }));
  }
  await userEvent.click(within(squat).getByRole('button', { name: 'Set 3 (AMRAP)' }));
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }));
  await expect.poll(async () => (await session())?.entries[2].sets.map((s) => s.reps)).toEqual([5, 5, 5]);
  await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(await screen.findByText('Home page')).toBeInTheDocument();
  const s = await session();
  expect(s?.status).toBe('finished');
  const meta = await db.meta.get('meta');
  expect(deriveState(meta!.settings, [s!], []).state.squat.workingKg).toBe(102.5);
});

test('shows plates for barbell lifts', async () => {
  renderPage();
  expect(within(await card('Bench press')).getByText('20')).toBeInTheDocument(); // 60kg = 20 each side
});

test('the weight stepper only offers loadable weights', async () => {
  const meta = await db.meta.get('meta');
  const s = meta!.settings;
  const bar = s.equipment.barbell as import('../../engine').BarbellEquipment;
  const { saveSettings } = await import('../../data/repo');
  await saveSettings(db, { ...s, equipment: { ...s.equipment, barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } });
  renderPage();
  await userEvent.click(within(await card('Bench press')).getByRole('button', { name: 'Edit Bench press weight' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Increase weight' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Increase weight' }));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await expect.poll(async () => (await session())?.entries[0].weightKg).toBe(62.5);
});
