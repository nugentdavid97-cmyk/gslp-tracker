import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { addEntries, getMeta, logWeight, saveProfile } from '../../data/repo';
import { defaultProfile } from '../../engine';
import { localDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';
import Settings from './Settings';

const today = localDate();
// Always 25 on the day the tests run (born 1 Jan, 25 years ago; today is never before 1 Jan).
const dob = `${Number(today.slice(0, 4)) - 25}-01-01`;
const profile = { ...defaultProfile(), sex: 'male' as const, dob, heightCm: 182.88, activity: 'light' as const };

beforeEach(async () => { await resetDb(); await seedSettings(); });

const home = () => render(
  <MemoryRouter>
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/food" element={<h1>Food page</h1>} />
      <Route path="/plates" element={<h1>Plates page</h1>} />
      <Route path="/settings" element={<h1>Settings page</h1>} />
    </Routes>
  </MemoryRouter>,
);

test('the profile form gives the formula targets and saves', async () => {
  await logWeight(db, today, 140);
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent(/fill in your details/i);
  await userEvent.click(screen.getByRole('button', { name: 'Male' }));
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: dob } });
  await userEvent.clear(screen.getByLabelText('Height (ft)'));
  await userEvent.type(screen.getByLabelText('Height (ft)'), '6');
  await userEvent.clear(screen.getByLabelText('Height (in)'));
  await userEvent.type(screen.getByLabelText('Height (in)'), '0');
  await userEvent.selectOptions(screen.getByLabelText('Activity level'), 'light');
  const readout = screen.getByRole('status', { name: 'Your targets' });
  expect(readout).toHaveTextContent('2,780 kcal');
  expect(readout).toHaveTextContent('170 g protein');
  expect(readout).toHaveTextContent('Maintenance 3,332 kcal');
  expect(readout).toHaveTextContent('not medical advice');
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(async () => expect((await getMeta(db))?.profile).toMatchObject({ sex: 'male', dob, activity: 'light', rateKgPerWeek: 0.5 }));
  expect((await getMeta(db))?.profile?.heightCm).toBeCloseTo(182.88, 1);
});

test('changing the loss rate changes the target', async () => {
  await logWeight(db, today, 140);
  await saveProfile(db, profile);
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  await userEvent.selectOptions(screen.getByLabelText('Weekly weight loss'), '0.75');
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent('2,510 kcal');
  expect(screen.getByRole('status', { name: 'Your targets' })).not.toHaveTextContent('Capped');
  await userEvent.selectOptions(screen.getByLabelText('Weekly weight loss'), '1');
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent('2,420 kcal');
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent('Capped at your BMR');
});

test('log weight from Home saves today', async () => {
  home();
  await userEvent.click(await screen.findByRole('button', { name: 'Log weight' }));
  const sheet = screen.getByRole('dialog', { name: 'Log weight' });
  await userEvent.type(within(sheet).getByLabelText('Weight (kg)'), '140.4');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(await db.weights.get(today)).toEqual({ date: today, kg: 140.4 }));
  expect(await screen.findByText(/140\.4 kg today/)).toBeInTheDocument();
});

test('the log weight sheet starts at your last weigh-in and refuses nonsense', async () => {
  await logWeight(db, '2020-01-01', 141.2);
  home();
  await userEvent.click(await screen.findByRole('button', { name: 'Log weight' }));
  const sheet = screen.getByRole('dialog', { name: 'Log weight' });
  expect(within(sheet).getByLabelText('Weight (kg)')).toHaveValue(141.2);
  await userEvent.clear(within(sheet).getByLabelText('Weight (kg)'));
  await userEvent.type(within(sheet).getByLabelText('Weight (kg)'), '4');
  expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('today card shows calories left and protein so far', async () => {
  await logWeight(db, today, 140);
  await saveProfile(db, profile);
  await addEntries(db, [{ id: 'e1', date: today, meal: 'lunch', name: 'Wrap', amount: { servings: 1 }, kcal: 500, protein: 30, carbs: null, fat: null, createdAt: 'x' }]);
  home();
  const card = await screen.findByRole('link', { name: /kcal left/i });
  await waitFor(() => expect(card).toHaveTextContent('2,280'));
  expect(card).toHaveTextContent('30 / 170 g protein');
  await userEvent.click(card);
  expect(await screen.findByText('Food page')).toBeInTheDocument();
});

test('without a profile the today card asks you to set one up', async () => {
  home();
  expect(await screen.findByRole('link', { name: /set up your profile/i })).toHaveAttribute('href', '/settings');
});

test('home links to the plate calculator', async () => {
  home();
  await userEvent.click(await screen.findByRole('link', { name: 'Plate calculator' }));
  expect(await screen.findByText('Plates page')).toBeInTheDocument();
});

test('with no weigh-in the readout asks for one', async () => {
  await saveProfile(db, profile);
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  expect(screen.getByRole('status', { name: 'Your targets' })).toHaveTextContent(/log your weight on home/i);
});
