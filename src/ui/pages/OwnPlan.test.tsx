import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { putSession, savePlan } from '../../data/repo';
import type { CustomSession, PlanConfig } from '../../engine';
import { Shell } from '../App';
import { resetDb, seedSettings } from '../testUtils';

const plan: PlanConfig = {
  mode: 'custom',
  exercises: [{ id: 'c-1', name: 'Landmine press', equipment: 'barbell' }],
  workouts: [
    { id: 'w1', name: 'Push', items: [{ exerciseId: 'bench', sets: 3, reps: 8, restSec: 120 }, { exerciseId: 'c-1', sets: 2, reps: 10, restSec: 90 }] },
    { id: 'w2', name: 'Pull', items: [{ exerciseId: 'pullUp', sets: 3, reps: 6, restSec: 90 }] },
  ],
};
const pushDone: CustomSession = {
  kind: 'custom', id: 'old', workoutId: 'w1', workoutName: 'Push', startedAt: '2026-01-05T10:00:00.000Z', finishedAt: '2026-01-05T11:00:00.000Z', status: 'finished',
  entries: [{ exerciseId: 'bench', weightKg: 60, sets: [{ targetReps: 8, reps: 8, amrap: false, weightKg: 60 }] }],
};

beforeEach(async () => { await resetDb(); await seedSettings(); await savePlan(db, plan); });
const app = (path = '/') => render(<MemoryRouter initialEntries={[path]}><Shell /></MemoryRouter>);

test('Home suggests the next workout with last weights, and any workout can be chosen', async () => {
  await putSession(db, { ...pushDone, workoutId: 'w2', workoutName: 'Pull', id: 'p', startedAt: '2026-01-03T10:00:00.000Z', entries: [] });
  await putSession(db, pushDone); // Push was last, so Pull is next
  app();
  const hero = await screen.findByRole('region', { name: 'Next workout' });
  expect(within(hero).getByRole('heading', { name: 'Pull' })).toBeInTheDocument();
  expect(within(hero).getByText('Pull-up')).toBeInTheDocument();
  await userEvent.selectOptions(within(hero).getByLabelText('Choose workout'), 'Push');
  expect(within(hero).getByText('last: 60 kg × 8')).toBeInTheDocument();
  expect(within(hero).getByText('new')).toBeInTheDocument();
  expect(screen.queryByText('Working weights')).not.toBeInTheDocument();
  await userEvent.click(within(hero).getByRole('button', { name: 'Start workout' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Push' })).toBeInTheDocument();
  const s = (await db.sessions.where('status').equals('in_progress').first()) as CustomSession;
  expect(s).toMatchObject({ kind: 'custom', workoutId: 'w1', workoutName: 'Push' });
  expect(s.entries.map((e) => [e.exerciseId, e.weightKg, e.sets.length, e.sets[0].targetReps])).toEqual([['bench', 60, 3, 8], ['c-1', 0, 2, 10]]);
});

test('an own plan with no workouts says where to add them', async () => {
  await savePlan(db, { ...plan, workouts: [] });
  app();
  expect(await screen.findByRole('link', { name: /add your workouts/i })).toBeInTheDocument();
});

test('logging an own-plan workout: weights from last time, steps, a new lift, extra sets, finish', async () => {
  await putSession(db, { ...pushDone, workoutId: 'w2', workoutName: 'Pull' }); // Pull was last, so Push is next
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  const bench = await screen.findByRole('region', { name: 'Bench press' });
  expect(within(bench).getByLabelText('Bench press weight (kg)')).toHaveValue(60);
  await userEvent.click(within(bench).getByRole('button', { name: 'Set 1' }));
  await userEvent.click(within(bench).getByRole('button', { name: 'Increase Bench press weight' }));
  expect(within(bench).getByLabelText('Bench press weight (kg)')).toHaveValue(62.5);
  // tapped straight after +: the set must still get the new weight
  await userEvent.click(within(bench).getByRole('button', { name: 'Set 2' }));
  await userEvent.click(within(bench).getByRole('button', { name: 'Add set' }));
  await waitFor(() => expect(within(bench).getAllByRole('button', { name: /^Set \d$/ })).toHaveLength(4));

  const lm = screen.getByRole('region', { name: 'Landmine press' });
  expect(within(lm).getByLabelText('Landmine press weight (kg)')).toHaveValue(null);
  await userEvent.click(within(lm).getByRole('button', { name: 'Set 1' }));
  expect(within(lm).getByText(/enter a weight first/i)).toBeInTheDocument();
  expect(within(lm).getByRole('button', { name: 'Set 1' })).toHaveAttribute('aria-pressed', 'false');
  await userEvent.type(within(lm).getByLabelText('Landmine press weight (kg)'), '30');
  await userEvent.click(within(lm).getByRole('button', { name: 'Set 1' }));
  await waitFor(() => expect(within(lm).getByRole('button', { name: 'Set 1' })).toHaveAttribute('aria-pressed', 'true'));

  await waitFor(async () => {
    const s = (await db.sessions.where('status').equals('in_progress').first())!;
    expect(s.entries[0].sets.map((x) => [x.reps, x.weightKg])).toEqual([[8, 60], [8, 62.5], [null, undefined], [null, undefined]]);
    expect(s.entries[1].sets[0]).toMatchObject({ reps: 10, weightKg: 30 });
  });
  window.confirm = () => true;
  await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await userEvent.click(await screen.findByRole('link', { name: /progress/i }));
  await userEvent.click(await screen.findByRole('button', { name: 'Landmine press' }));
  expect(screen.getByRole('group', { name: 'Heaviest' })).toHaveTextContent('30 kg');
  await userEvent.click(screen.getByRole('button', { name: 'Bench press' }));
  expect(screen.getByRole('group', { name: 'Heaviest' })).toHaveTextContent('62.5 kg');
});

test('bodyweight lifts start at 0 added and can be logged straight away', async () => {
  await savePlan(db, { ...plan, workouts: [plan.workouts[1]] });
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  const pu = await screen.findByRole('region', { name: 'Pull-up' });
  expect(within(pu).getByText(/added weight/i)).toBeInTheDocument();
  await userEvent.click(within(pu).getByRole('button', { name: 'Set 1' }));
  await waitFor(() => expect(within(pu).getByRole('button', { name: 'Set 1' })).toHaveAttribute('aria-pressed', 'true'));
});

test('History shows own-plan workouts by name and can open them', async () => {
  await putSession(db, pushDone);
  app('/history');
  const item = await screen.findByRole('link', { name: /push/i });
  expect(item).toHaveTextContent('Bench press');
  await userEvent.click(item);
  expect(await screen.findByRole('heading', { level: 1, name: 'Edit workout' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Bench press' })).toBeInTheDocument();
});

test('History shows the heaviest weight actually lifted, not one selected and never used', async () => {
  await putSession(db, { ...pushDone, entries: [{ exerciseId: 'bench', weightKg: 62.5, sets: [{ targetReps: 8, reps: 8, amrap: false, weightKg: 60 }, { targetReps: 8, reps: null, amrap: false }] }] });
  app('/history');
  const item = await screen.findByRole('link', { name: /push/i });
  expect(item).toHaveTextContent('60 × 8, –');
});

test('correcting the weight of a past own-plan workout updates its logged sets', async () => {
  await putSession(db, { ...pushDone, entries: [{ exerciseId: 'bench', weightKg: 600, sets: [{ targetReps: 8, reps: 8, amrap: false, weightKg: 600 }, { targetReps: 8, reps: 8, amrap: false, weightKg: 600 }] }] });
  app('/history/old');
  const bench = await screen.findByRole('region', { name: 'Bench press' });
  const box = within(bench).getByLabelText('Bench press weight (kg)');
  await userEvent.clear(box);
  await userEvent.type(box, '60');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(async () => expect((await db.sessions.get('old'))!.entries[0].sets.map((x) => x.weightKg)).toEqual([60, 60]));
});
