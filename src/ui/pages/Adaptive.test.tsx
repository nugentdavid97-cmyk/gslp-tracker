import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { addEntries, getMeta, logWeight, saveProfile } from '../../data/repo';
import { adaptiveTarget, bmr, defaultProfile, targets, trendSeries, type DiaryEntry } from '../../engine';
import { fmtInt, localDate, shiftDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';
import Settings from './Settings';

const today = localDate();
const dob = `${Number(today.slice(0, 4)) - 25}-01-01`;
const profile = { ...defaultProfile(), sex: 'male' as const, dob, heightCm: 182.88, activity: 'light' as const };
// Seven weigh-ins, every 3 days, falling 0.3 kg each time.
const WEIGHTS = Array.from({ length: 7 }, (_, i) => ({ date: shiftDate(today, -19 + i * 3), kg: 100 - 0.3 * i }));
const day = (date: string, kcal: number): DiaryEntry => ({ id: `d${date}`, date, meal: 'lunch', name: 'Food', amount: { grams: 1 }, kcal, protein: 0, carbs: null, fat: null, createdAt: 'x' });

beforeEach(async () => {
  await resetDb(); await seedSettings();
  for (const w of WEIGHTS) await logWeight(db, w.date, w.kg);
  await saveProfile(db, profile);
});

async function logDays(n: number, kcal = 2900) {
  await addEntries(db, Array.from({ length: n }, (_, i) => day(shiftDate(today, -1 - i), kcal)));
}
function expected() {
  const trend = trendSeries(WEIGHTS);
  const kg = trend[trend.length - 1].trendKg;
  const now = targets(profile, kg, today)!;
  const s = adaptiveTarget({ days: Array.from({ length: 21 }, (_, i) => ({ date: shiftDate(today, -1 - i), kcal: 2900 })), weighIns: WEIGHTS, today, rateKgPerWeek: 0.5, bmr: bmr({ sex: 'male', kg, cm: 182.88, age: 25 }), current: now.calories })!;
  expect(Math.abs(s.calories - now.calories)).toBeGreaterThanOrEqual(100);
  return s;
}
const home = () => render(<MemoryRouter><Routes><Route path="/" element={<Dashboard />} /></Routes></MemoryRouter>);

test('after 3 weeks of logs Home suggests a target from your real burn; using it changes your target', async () => {
  await logDays(21);
  const s = expected();
  home();
  const card = await screen.findByRole('region', { name: 'Suggested calorie target' });
  expect(card).toHaveTextContent(`about ${fmtInt(s.maintenance)} kcal a day`);
  await userEvent.click(within(card).getByRole('button', { name: `Use ${fmtInt(s.calories)} kcal` }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Suggested calorie target' })).not.toBeInTheDocument());
  expect((await getMeta(db))?.profile?.kcalTarget).toEqual({ kcal: s.calories, on: today, rate: 0.5 });
  expect(await screen.findByText(new RegExp(`of ${fmtInt(s.calories)} kcal`))).toBeInTheDocument();
});

test('Not now hides the suggestion for a week', async () => {
  await logDays(21);
  const { unmount } = home();
  await userEvent.click(within(await screen.findByRole('region', { name: 'Suggested calorie target' })).getByRole('button', { name: 'Not now' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Suggested calorie target' })).not.toBeInTheDocument());
  expect((await getMeta(db))?.profile?.adaptSeenOn).toBe(today);
  unmount();
  home();
  await screen.findByRole('heading', { name: /Today|Next workout/ }).catch(() => null);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole('region', { name: 'Suggested calorie target' })).not.toBeInTheDocument();
  const meta = (await getMeta(db))!;
  await saveProfile(db, { ...meta.profile!, adaptSeenOn: shiftDate(today, -7) });
  expect(await screen.findByRole('region', { name: 'Suggested calorie target' })).toBeInTheDocument();
});

test('no suggestion with under 14 days of food logged', async () => {
  await logDays(13);
  home();
  await screen.findAllByText(/kcal/);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole('region', { name: 'Suggested calorie target' })).not.toBeInTheDocument();
});

test('Settings shows an adjusted target and can go back to the formula', async () => {
  await saveProfile(db, { ...profile, kcalTarget: { kcal: 2010, on: shiftDate(today, -3), rate: 0.5 } });
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  const box = screen.getByRole('status', { name: 'Your targets' });
  expect(box).toHaveTextContent('2,010 kcal');
  expect(box).toHaveTextContent(/adjusted from your own logs/i);
  await userEvent.click(within(box).getByRole('button', { name: 'Use the formula instead' }));
  await waitFor(async () => expect((await getMeta(db))?.profile?.kcalTarget).toBeUndefined());
  expect(box).not.toHaveTextContent(/adjusted from your own logs/i);
});

test('saving a different activity level in Settings goes back to the formula target', async () => {
  await saveProfile(db, { ...profile, kcalTarget: { kcal: 2010, on: shiftDate(today, -3), rate: 0.5 } });
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  await userEvent.selectOptions(screen.getByLabelText('Activity level'), 'moderate');
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(async () => expect((await getMeta(db))?.profile?.activity).toBe('moderate'));
  expect((await getMeta(db))?.profile?.kcalTarget).toBeUndefined();
});
