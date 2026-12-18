import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { buildExport } from '../../data/backup';
import { createDb } from '../../data/db';
import { db } from '../../data/db';
import { completeSetup, getMeta, getPlan } from '../../data/repo';
import { defaultPlan, defaultProfile, defaultSettings } from '../../engine';
import { Shell } from '../App';
import { localDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';

beforeEach(async () => { await resetDb(); localStorage.clear(); });
const app = (path = '/') => render(<MemoryRouter initialEntries={[path]}><Shell /></MemoryRouter>);
const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));
const type = async (label: string, text: string) => { const el = screen.getByLabelText(label); await userEvent.clear(el); await userEvent.type(el, text); };

async function aboutYou(name = 'Sam') {
  await userEvent.click(await screen.findByRole('button', { name: 'Get started' }));
  expect(screen.getByText('Step 2 of 6')).toBeInTheDocument();
  await type('Name', name);
  await userEvent.click(screen.getByRole('button', { name: 'Female' }));
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1995-03-02' } });
  await type('Height (ft)', '5');
  await type('Height (in)', '5');
}

test('a new phone goes straight to setup, from any page', async () => {
  app('/progress');
  expect(await screen.findByText(/let.s set up your app/i)).toBeInTheDocument();
  expect(screen.getByText('Step 1 of 6')).toBeInTheDocument();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
});

test('a phone that is already set up never sees setup', async () => {
  await seedSettings();
  app('/setup');
  expect(await screen.findByRole('heading', { level: 1, name: 'Lifts' })).toBeInTheDocument();
  expect(screen.queryByText(/let.s set up your app/i)).not.toBeInTheDocument();
});

test('own plan in stone: the whole run saves everything and lands on Home', async () => {
  app();
  await aboutYou();
  await next();

  await userEvent.click(screen.getByRole('button', { name: 'st & lb' }));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await type('Stone', '10');
  await type('Pounds', '0');
  await next();

  await userEvent.selectOptions(screen.getByLabelText('Activity level'), 'moderate');
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent(/kcal/);
  await next();

  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: /my own plan/i }));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Add workout' }));
  await type('Workout 1 name', 'Push');
  await userEvent.click(screen.getByRole('button', { name: 'Add exercise to Push' }));
  const picker = screen.getByRole('dialog', { name: 'Add exercise' });
  await userEvent.type(within(picker).getByLabelText('Search exercises'), 'dip');
  await userEvent.click(within(picker).getByRole('button', { name: 'Dip' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await next();

  expect(screen.getByText('Step 6 of 6')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Teal' }));
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#14b8a6');
  await userEvent.click(screen.getByRole('button', { name: 'Finish' }));

  expect(await screen.findByRole('heading', { level: 1, name: "Sam's Lifts" })).toBeInTheDocument();
  const meta = await getMeta(db);
  expect(meta?.settings).toEqual(defaultSettings());
  expect(meta?.profile).toMatchObject({ name: 'Sam', theme: 'teal', bodyweightUnit: 'st', sex: 'female', dob: '1995-03-02', activity: 'moderate', rateKgPerWeek: 0.5 });
  expect(meta?.profile?.heightCm).toBeCloseTo(165.1, 1);
  const plan = await getPlan(db);
  expect(plan.mode).toBe('custom');
  expect(plan.workouts).toEqual([{ id: expect.any(String), name: 'Push', items: [{ exerciseId: 'dip', sets: 3, reps: 8, restSec: 90 }] }]);
  expect(await db.weights.toArray()).toEqual([{ date: localDate(), kg: 63.5 }]); // 10 st 0 lb
  expect(localStorage.getItem('lifts-theme')).toBe('teal');
});

test('GSLP preset: starting weights are saved; Back keeps what was typed', async () => {
  app();
  await aboutYou('Chris');
  await next();
  await type('Weight (kg)', '90');
  await next();
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByLabelText('Weight (kg)')).toHaveValue(90);
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByLabelText('Name')).toHaveValue('Chris');
  await next(); await next();
  await userEvent.selectOptions(screen.getByLabelText('Activity level'), 'light');
  await next();
  await userEvent.click(screen.getByRole('button', { name: /gslp preset/i }));
  await type('Squat start (kg)', '60');
  await next();
  await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(await screen.findByRole('heading', { level: 1, name: "Chris's Lifts" })).toBeInTheDocument();
  expect((await getMeta(db))?.settings.exercises.squat.startKg).toBe(60);
  expect((await getMeta(db))?.profile?.theme).toBe('red');
  expect(await getPlan(db)).toEqual(defaultPlan());
});

test('Next stays off until a step is filled in', async () => {
  app();
  await userEvent.click(await screen.findByRole('button', { name: 'Get started' }));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await aboutYouNoStart();
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  await type('Name', ' ');
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});
async function aboutYouNoStart() {
  await type('Name', 'Sam');
  await userEvent.click(screen.getByRole('button', { name: 'Male' }));
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1995-03-02' } });
  await type('Height (ft)', '6');
}

test('restoring a backup from the welcome screen skips setup', async () => {
  const other = createDb(crypto.randomUUID());
  await completeSetup(other, { settings: defaultSettings(), plan: defaultPlan(), profile: { ...defaultProfile(), name: 'Alex' }, weighIn: { date: '2026-01-05', kg: 80 } });
  const { text } = await buildExport(other);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  app();
  await screen.findByRole('button', { name: 'Get started' });
  await userEvent.upload(screen.getByLabelText('Backup file'), new File([text], 'b.json', { type: 'application/json' }));
  expect(await screen.findByRole('heading', { level: 1, name: "Alex's Lifts" })).toBeInTheDocument();
  await waitFor(async () => expect((await getMeta(db))?.profile?.name).toBe('Alex'));
});
