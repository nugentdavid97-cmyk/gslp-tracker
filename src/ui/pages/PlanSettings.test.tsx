import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { getPlan, savePlan } from '../../data/repo';
import { defaultPlan, type PlanConfig } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Settings from './Settings';

beforeEach(async () => { await resetDb(); await seedSettings(); vi.restoreAllMocks(); });
const page = () => render(<MemoryRouter><Settings /></MemoryRouter>);
const plan: PlanConfig = {
  mode: 'custom', exercises: [],
  workouts: [
    { id: 'w1', name: 'Push', items: [{ exerciseId: 'bench', sets: 3, reps: 8, restSec: 120 }, { exerciseId: 'dip', sets: 3, reps: 10, restSec: 90 }] },
    { id: 'w2', name: 'Pull', items: [{ exerciseId: 'pullUp', sets: 3, reps: 8, restSec: 90 }] },
  ],
};

test('switching to your own plan asks first, says history is kept, and hides GSLP-only settings', async () => {
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
  page();
  await userEvent.click(await screen.findByText('Plan'));
  expect(screen.getByText('Starting weights')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'My own plan' }));
  expect(ask).toHaveBeenCalledWith(expect.stringMatching(/history is kept/i));
  expect(await getPlan(db)).toEqual(defaultPlan());
  ask.mockReturnValue(true);
  await userEvent.click(screen.getByRole('button', { name: 'My own plan' }));
  expect((await getPlan(db)).mode).toBe('custom');
  await waitFor(() => expect(screen.queryByText('Starting weights')).not.toBeInTheDocument());
  for (const s of ['Progression', 'Rest timers', 'Accessories']) expect(screen.queryByText(s)).not.toBeInTheDocument();
  expect(screen.queryByText('Set working weight now')).not.toBeInTheDocument();
  expect(screen.getByText('Equipment')).toBeInTheDocument();
});

test('own-plan workouts can be built, reordered, edited and saved', async () => {
  await savePlan(db, { ...plan, workouts: [] });
  page();
  await userEvent.click(await screen.findByText('Plan'));
  await userEvent.click(screen.getByRole('button', { name: 'Add workout' }));
  await userEvent.type(screen.getByLabelText('Workout 1 name'), 'Legs');
  await userEvent.click(screen.getByRole('button', { name: 'Add exercise to Legs' }));
  const picker = screen.getByRole('dialog', { name: 'Add exercise' });
  await userEvent.type(within(picker).getByLabelText('Search exercises'), 'Belt squat');
  await userEvent.click(within(picker).getByRole('button', { name: 'Create exercise' }));
  expect(within(picker).getByLabelText('Exercise name')).toHaveValue('Belt squat');
  await userEvent.click(within(picker).getByRole('button', { name: 'Machine / cable' }));
  await userEvent.click(within(picker).getByRole('button', { name: 'Create and add' }));
  const legs = screen.getByRole('region', { name: 'Legs' });
  await userEvent.clear(within(legs).getByLabelText('Reps'));
  await userEvent.type(within(legs).getByLabelText('Reps'), '12');
  await userEvent.click(screen.getByRole('button', { name: 'Add workout' }));
  await userEvent.type(screen.getByLabelText('Workout 2 name'), 'Arms');
  expect(screen.getByRole('button', { name: 'Save plan' })).toBeDisabled(); // Arms has no exercises yet
  await userEvent.click(screen.getByRole('button', { name: 'Add exercise to Arms' }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bicep curl' }));
  await userEvent.click(screen.getByRole('button', { name: 'Move Arms up' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save plan' }));
  expect(await screen.findByText('Plan saved.')).toBeInTheDocument();
  const saved = await getPlan(db);
  expect(saved.workouts.map((w) => w.name)).toEqual(['Arms', 'Legs']);
  expect(saved.workouts[1].items).toEqual([{ exerciseId: expect.stringMatching(/^c-/), sets: 3, reps: 12, restSec: 90 }]);
  expect(saved.exercises).toEqual([{ id: saved.workouts[1].items[0].exerciseId, name: 'Belt squat', equipment: 'machine' }]);
});

test('deleting a workout needs a second tap', async () => {
  await savePlan(db, plan);
  page();
  await userEvent.click(await screen.findByText('Plan'));
  await userEvent.click(screen.getByRole('button', { name: 'Delete Pull' }));
  expect(screen.getByRole('region', { name: 'Pull' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Tap again to delete' }));
  expect(screen.queryByRole('region', { name: 'Pull' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Remove Bench press' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save plan' }));
  expect(await screen.findByText('Plan saved.')).toBeInTheDocument();
  expect((await getPlan(db)).workouts).toEqual([{ id: 'w1', name: 'Push', items: [{ exerciseId: 'dip', sets: 3, reps: 10, restSec: 90 }] }]);
});
