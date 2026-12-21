import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { addEntries, logWeight, putFood, saveProfile } from '../../data/repo';
import { defaultProfile, type DiaryEntry } from '../../engine';
import { fmtDay, localDate, shiftDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';
import Food from './Food';

const today = localDate();
const tomorrow = shiftDate(today, 1);
const profile = { ...defaultProfile(), sex: 'male' as const, dob: `${Number(today.slice(0, 4)) - 25}-01-01`, heightCm: 182.88, activity: 'light' as const };
const oatsEntry = (over: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: 'e1', date: today, meal: 'breakfast', name: 'Oats', foodId: 'f1', amount: { grams: 80 }, kcal: 300, protein: 10, carbs: null, fat: null, createdAt: '2026-01-01T08:00:00.000Z', ...over,
});

beforeEach(async () => {
  await resetDb();
  await seedSettings();
  await logWeight(db, today, 140);
  await saveProfile(db, profile);
});

const renderPage = () => render(<MemoryRouter><Food /></MemoryRouter>);
const section = async (name: string) => screen.findByRole('region', { name });

test('quick add updates the meal and what is left', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Lunch' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Lunch' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Quick add' }));
  await userEvent.type(within(sheet).getByLabelText('Calories (kcal)'), '500');
  await userEvent.type(within(sheet).getByLabelText('Protein (g)'), '30');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Lunch' }));
  await waitFor(async () => expect(within(await section('Lunch')).getByText('Quick add')).toBeInTheDocument());
  expect(within(await section('Lunch')).getByText('500 kcal · 30 g')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Calories left' })).toHaveTextContent('2,280');
});

test('a new food per 100 g is added by grams', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Breakfast' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Breakfast' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'My foods' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'New food' }));
  await userEvent.type(within(sheet).getByLabelText('Name'), 'Oats');
  await userEvent.type(within(sheet).getByLabelText('Calories (kcal)'), '120');
  await userEvent.type(within(sheet).getByLabelText('Protein (g)'), '4.27');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save food' }));
  const grams = await within(sheet).findByLabelText('Amount (g)');
  await userEvent.clear(grams);
  await userEvent.type(grams, '150');
  expect(within(sheet).getByRole('status')).toHaveTextContent('180 kcal · 6.4 g protein');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Breakfast' }));
  await waitFor(async () => expect(within(await section('Breakfast')).getByText('180 kcal · 6.4 g')).toBeInTheDocument());
  expect(await db.foods.count()).toBe(1);
});

test('an entry can be resized and deleted', async () => {
  await addEntries(db, [oatsEntry()]);
  renderPage();
  await userEvent.click(await within(await section('Breakfast')).findByRole('button', { name: /Oats/ }));
  const sheet = screen.getByRole('dialog', { name: 'Edit Oats' });
  await userEvent.clear(within(sheet).getByLabelText('Amount (g)'));
  await userEvent.type(within(sheet).getByLabelText('Amount (g)'), '160');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect((await db.diary.get('e1'))?.kcal).toBe(600));
  await userEvent.click(await within(await section('Breakfast')).findByRole('button', { name: /Oats/ }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Edit Oats' })).getByRole('button', { name: 'Delete' }));
  await waitFor(async () => expect(await db.diary.count()).toBe(0));
});

test('a meal saved one day can be added on another', async () => {
  await addEntries(db, [oatsEntry(), oatsEntry({ id: 'e2', name: 'Milk', kcal: 100, protein: 7 })]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Breakfast options' }));
  let sheet = screen.getByRole('dialog', { name: 'Breakfast' });
  await userEvent.type(within(sheet).getByLabelText('Meal name'), 'Usual breakfast');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save meal' }));
  await waitFor(async () => expect(await db.savedMeals.count()).toBe(1));

  await userEvent.click(screen.getByRole('button', { name: 'Next day' }));
  expect(await screen.findByRole('heading', { level: 1, name: fmtDay(tomorrow) })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add food to Dinner' }));
  sheet = screen.getByRole('dialog', { name: 'Add to Dinner' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Saved meals' }));
  await userEvent.click(await within(sheet).findByRole('button', { name: /^Usual breakfast/ }));
  await waitFor(async () => expect(await db.diary.where('date').equals(tomorrow).count()).toBe(2));
  expect(within(await section('Dinner')).getByText('400 kcal · 17 g')).toBeInTheDocument();
});

test('a meal can be copied to tomorrow and cleared', async () => {
  await addEntries(db, [oatsEntry()]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Breakfast options' }));
  const sheet = screen.getByRole('dialog', { name: 'Breakfast' });
  expect(within(sheet).getByLabelText('Copy to')).toHaveValue(tomorrow);
  await userEvent.click(within(sheet).getByRole('button', { name: 'Copy' }));
  await waitFor(async () => expect(await db.diary.where('date').equals(tomorrow).count()).toBe(1));

  await userEvent.click(await screen.findByRole('button', { name: 'Breakfast options' }));
  const again = screen.getByRole('dialog', { name: 'Breakfast' });
  await userEvent.click(within(again).getByRole('button', { name: 'Clear Breakfast' }));
  await userEvent.click(within(again).getByRole('button', { name: 'Tap again to clear' }));
  await waitFor(async () => expect(await db.diary.where('date').equals(today).count()).toBe(0));
  expect(await db.diary.where('date').equals(tomorrow).count()).toBe(1);
});

test('recent foods are offered first', async () => {
  await putFood(db, { id: 'f1', name: 'Oats', basis: 'per100g', kcal: 375, protein: 12.5, carbs: null, fat: null, source: 'custom', updatedAt: 'x' });
  await addEntries(db, [oatsEntry({ date: shiftDate(today, -1) })]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Snacks' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Snacks' });
  expect(within(sheet).getByRole('tab', { name: 'Recent' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.click(await within(sheet).findByRole('button', { name: /Oats/ }));
  expect(within(sheet).getByLabelText('Amount (g)')).toHaveValue(100);
});

test('date arrows move between days and back to today', async () => {
  renderPage();
  expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Previous day' }));
  expect(await screen.findByRole('heading', { level: 1, name: fmtDay(shiftDate(today, -1)) })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Today' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
});

test('double-tapping add only logs the food once', async () => {
  await putFood(db, { id: 'f1', name: 'Oats', basis: 'per100g', kcal: 375, protein: 12.5, carbs: null, fat: null, source: 'custom', updatedAt: 'x' });
  await addEntries(db, [oatsEntry({ date: shiftDate(today, -1) })]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Lunch' }));
  let sheet = screen.getByRole('dialog', { name: 'Add to Lunch' });
  await userEvent.click(await within(sheet).findByRole('button', { name: /Oats/ }));
  await userEvent.dblClick(within(sheet).getByRole('button', { name: 'Add to Lunch' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Dinner' }));
  sheet = screen.getByRole('dialog', { name: 'Add to Dinner' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Quick add' }));
  await userEvent.type(within(sheet).getByLabelText('Calories (kcal)'), '500');
  await userEvent.dblClick(within(sheet).getByRole('button', { name: 'Add to Dinner' }));
  await waitFor(async () => expect(await db.diary.where('date').equals(today).count()).toBe(2));
  await new Promise((r) => setTimeout(r, 100));
  expect(await db.diary.where('date').equals(today).count()).toBe(2);
});

test('double-tapping a saved meal or Copy only adds once', async () => {
  const { id: _i, date: _d, meal: _m, createdAt: _c, ...item } = oatsEntry();
  await db.savedMeals.put({ id: 'm1', name: 'Usual', items: [item] });
  await addEntries(db, [oatsEntry()]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Lunch' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Lunch' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'Saved meals' }));
  await userEvent.dblClick(await within(sheet).findByRole('button', { name: /^Usual/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Breakfast options' }));
  await userEvent.dblClick(within(screen.getByRole('dialog', { name: 'Breakfast' })).getByRole('button', { name: 'Copy' }));
  await new Promise((r) => setTimeout(r, 150));
  expect(await db.diary.where('date').equals(today).count()).toBe(2);
  expect(await db.diary.where('date').equals(tomorrow).count()).toBe(1);
});

const yesterday = shiftDate(today, -1);

test("an empty meal offers yesterday's version of it in one tap", async () => {
  await addEntries(db, [oatsEntry({ date: yesterday }), oatsEntry({ id: 'e2', date: yesterday, meal: 'lunch', name: 'Chicken wrap' })]);
  renderPage();
  const breakfast = await section('Breakfast');
  await userEvent.click(within(breakfast).getByRole('button', { name: "Copy yesterday's breakfast" }));
  expect(await within(breakfast).findByText('Oats')).toBeInTheDocument();
  expect(within(breakfast).queryByRole('button', { name: /Copy yesterday/ })).not.toBeInTheDocument();
  expect(within(await section('Lunch')).queryByText('Chicken wrap')).not.toBeInTheDocument();
  expect(within(await section('Dinner')).queryByRole('button', { name: /Copy yesterday/ })).not.toBeInTheDocument();
});

test('an empty day can copy all of yesterday', async () => {
  await addEntries(db, [oatsEntry({ date: yesterday }), oatsEntry({ id: 'e2', date: yesterday, meal: 'lunch', name: 'Chicken wrap' })]);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Copy all of yesterday' }));
  expect(await within(await section('Breakfast')).findByText('Oats')).toBeInTheDocument();
  expect(within(await section('Lunch')).getByText('Chicken wrap')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy all of yesterday' })).not.toBeInTheDocument();
  expect((await db.diary.where('date').equals(yesterday).count())).toBe(2);
});

test('a quick double tap on Copy all of yesterday copies once', async () => {
  await addEntries(db, [oatsEntry({ date: yesterday })]);
  renderPage();
  const btn = await screen.findByRole('button', { name: 'Copy all of yesterday' });
  btn.click(); btn.click();
  await waitFor(async () => expect(await db.diary.where('date').equals(today).count()).toBe(1));
  await new Promise((r) => setTimeout(r, 50));
  expect(await db.diary.where('date').equals(today).count()).toBe(1);
});

test('nothing to copy when yesterday is empty', async () => {
  renderPage();
  await section('Breakfast');
  expect(screen.queryByRole('button', { name: /Copy (all of )?yesterday/ })).not.toBeInTheDocument();
});

test('after copying one meal from yesterday, another can be copied too', async () => {
  await addEntries(db, [oatsEntry({ date: yesterday }), oatsEntry({ id: 'e2', date: yesterday, meal: 'lunch', name: 'Chicken wrap' })]);
  renderPage();
  await userEvent.click(within(await section('Breakfast')).getByRole('button', { name: "Copy yesterday's breakfast" }));
  await within(await section('Breakfast')).findByText('Oats');
  const lunchCopy = within(await section('Lunch')).getByRole('button', { name: "Copy yesterday's lunch" });
  expect(lunchCopy).toBeEnabled();
  await userEvent.click(lunchCopy);
  expect(await within(await section('Lunch')).findByText('Chicken wrap')).toBeInTheDocument();
});
