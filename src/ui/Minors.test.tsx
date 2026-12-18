import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '../data/db';
import { saveProfile, savePlan } from '../data/repo';
import { defaultProfile, restFor, type PlanConfig } from '../engine';
import { Shell } from './App';
import { applyTheme } from './theme';
import { resetDb, seedSettings } from './testUtils';

const plan: PlanConfig = {
  mode: 'custom', exercises: [],
  workouts: [{ id: 'w1', name: 'Push', items: [{ exerciseId: 'inclineBench', sets: 2, reps: 8, restSec: 120 }, { exerciseId: 'inclineBench', sets: 2, reps: 12, restSec: 45 }] }],
};
beforeEach(async () => { await resetDb(); await seedSettings(); localStorage.clear(); document.documentElement.removeAttribute('style'); });
afterEach(() => vi.restoreAllMocks());
const app = (path = '/') => render(<MemoryRouter initialEntries={[path]}><Shell /></MemoryRouter>);

test('the browser tab title uses your name', async () => {
  await saveProfile(db, { ...defaultProfile(), name: 'Sam' });
  app();
  await waitFor(() => expect(document.title).toBe("Sam's Lifts"));
});

test('applying a colour also sets the button text colour', () => {
  applyTheme('blue');
  expect(document.documentElement.style.getPropertyValue('--accent-ink')).toBe('#0e0f12');
});

test('a colour picked in Settings previews at once, and is dropped if you leave without saving', async () => {
  const { unmount } = app('/settings');
  await userEvent.click(await screen.findByText('Profile & targets'));
  await userEvent.click(within(screen.getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Purple' }));
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#b06ef8');
  unmount();
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#f25c5c');
});

test('a repeated exercise in one workout gets its own rest time', () => {
  expect(restFor(plan, 'w1', 'inclineBench', 0)).toBe(120);
  expect(restFor(plan, 'w1', 'inclineBench', 1)).toBe(45);
  expect(restFor(plan, 'w1', 'gone', 3)).toBe(90);
});

test('+ on an empty barbell then a quick tap logs the bar; two quick + taps count twice', async () => {
  await savePlan(db, plan);
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  const [first, second] = await screen.findAllByRole('region', { name: 'Incline bench press' });
  await userEvent.click(within(first).getByRole('button', { name: 'Increase Incline bench press weight' }));
  await userEvent.click(within(first).getByRole('button', { name: 'Set 1' }));
  expect(within(first).queryByText(/enter a weight first/i)).not.toBeInTheDocument();
  const plus = within(second).getByRole('button', { name: 'Increase Incline bench press weight' });
  plus.click(); plus.click(); plus.click();
  await waitFor(async () => {
    const s = (await db.sessions.where('status').equals('in_progress').first())!;
    expect(s.entries[0].sets[0]).toMatchObject({ reps: 8, weightKg: 20 });
    expect(s.entries[1].weightKg).toBe(25);
  });
  await waitFor(() => expect(within(second).getByLabelText('Incline bench press weight (kg)')).toHaveValue(25));
});

test('if starting a workout fails, you are told and can try again', async () => {
  await savePlan(db, plan);
  vi.spyOn(db.sessions, 'put').mockRejectedValueOnce(new Error('disk full'));
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  expect(await screen.findByText(/couldn.t start/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Start workout' })).toBeEnabled();
});

test('the refused-set hint is announced', async () => {
  await savePlan(db, { ...plan, workouts: [{ ...plan.workouts[0], items: [plan.workouts[0].items[0]] }] });
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Set 1' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/enter a weight first/i);
});

test('setup moves focus to each new step, and explains an out-of-range weight', async () => {
  await resetDb();
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Get started' }));
  expect(screen.getByRole('heading', { level: 1, name: 'About you' })).toHaveFocus();
  // jump to the bodyweight step via a filled About-you step
  await userEvent.type(screen.getByLabelText('Name'), 'Sam');
  await userEvent.click(screen.getByRole('button', { name: 'Male' }));
  const { fireEvent } = await import('@testing-library/react');
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1990-01-01' } });
  await userEvent.clear(screen.getByLabelText('Height (ft)'));
  await userEvent.type(screen.getByLabelText('Height (ft)'), '6');
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Your bodyweight' })).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'st & lb' }));
  await userEvent.type(screen.getByLabelText('Stone'), '12');
  await userEvent.type(screen.getByLabelText('Pounds'), '14');
  expect(screen.getByText(/pounds must be under 14/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'kg' }));
  await userEvent.clear(screen.getByLabelText('Weight (kg)'));
  await userEvent.type(screen.getByLabelText('Weight (kg)'), '5');
  expect(screen.getByText(/between 20 and 400 kg/i)).toBeInTheDocument();
});
