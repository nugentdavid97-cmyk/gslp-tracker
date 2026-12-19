import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { putFood, saveRecipe } from '../../data/repo';
import { resetDb, seedSettings } from '../testUtils';
import Food from './Food';

beforeEach(async () => {
  await resetDb(); await seedSettings();
  await putFood(db, { id: 'mince', name: 'Beef mince', basis: 'per100g', kcal: 250, protein: 26, carbs: 0, fat: 15, source: 'custom', updatedAt: 'x' });
  await putFood(db, { id: 'rice', name: 'Rice', basis: 'per100g', kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, source: 'custom', updatedAt: 'x' });
});
const myFoods = async () => {
  render(<MemoryRouter><Food /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Dinner' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Dinner' });
  await userEvent.click(within(sheet).getByRole('tab', { name: 'My foods' }));
  return sheet;
};
const addIngredient = async (editor: HTMLElement, name: string, grams: string) => {
  await userEvent.click(within(editor).getByRole('button', { name: 'Add ingredient' }));
  const pick = screen.getByRole('dialog', { name: 'Add to recipe' });
  await userEvent.click(within(pick).getByRole('tab', { name: 'My foods' }));
  await userEvent.click(await within(pick).findByRole('button', { name: new RegExp(name) }));
  await userEvent.clear(within(pick).getByLabelText('Amount (g)'));
  await userEvent.type(within(pick).getByLabelText('Amount (g)'), grams);
  await userEvent.click(within(pick).getByRole('button', { name: 'Add to recipe' }));
};

test('make a recipe from two foods, then log 350 g of it', async () => {
  const sheet = await myFoods();
  await userEvent.click(within(sheet).getByRole('button', { name: 'New recipe' }));
  const editor = screen.getByRole('dialog', { name: 'New recipe' });
  await userEvent.type(within(editor).getByLabelText('Recipe name'), 'Chilli');
  await addIngredient(editor, 'Beef mince', '500');
  await addIngredient(editor, 'Rice', '400');
  expect(within(editor).getByText(/Whole dish: 1,770 kcal/)).toBeInTheDocument();
  await userEvent.type(within(editor).getByLabelText('Cooked weight (g)'), '2000');
  expect(within(editor).getByText(/Per 100 g: 89 kcal/)).toBeInTheDocument();
  await userEvent.click(within(editor).getByRole('button', { name: 'Save recipe' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New recipe' })).not.toBeInTheDocument());

  await userEvent.click(await within(sheet).findByRole('button', { name: /Chilli.*Recipe/ }));
  await userEvent.clear(within(sheet).getByLabelText('Amount (g)'));
  await userEvent.type(within(sheet).getByLabelText('Amount (g)'), '350');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Dinner' }));
  await waitFor(async () => expect((await db.diary.toArray())[0]).toMatchObject({ name: 'Chilli', meal: 'dinner', kcal: 312 }));
});

test('the ingredient picker offers foods only: no recipes, saved meals or quick add', async () => {
  await saveRecipe(db, { id: 'r1', name: 'Chilli', foodId: 'f1', cookedG: 1000, updatedAt: '', items: [{ name: 'Rice', amount: { grams: 100 }, kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 }] }, 'now');
  const sheet = await myFoods();
  await userEvent.click(within(sheet).getByRole('button', { name: 'New recipe' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'New recipe' })).getByRole('button', { name: 'Add ingredient' }));
  const pick = screen.getByRole('dialog', { name: 'Add to recipe' });
  expect(within(pick).queryByRole('tab', { name: 'Saved meals' })).not.toBeInTheDocument();
  expect(within(pick).queryByRole('tab', { name: 'Quick add' })).not.toBeInTheDocument();
  await userEvent.click(within(pick).getByRole('tab', { name: 'My foods' }));
  expect(await within(pick).findByRole('button', { name: /Rice/ })).toBeInTheDocument();
  expect(within(pick).queryByRole('button', { name: /Chilli/ })).not.toBeInTheDocument();
});

test('edit a recipe: change an amount and the cooked weight; then delete it with two taps', async () => {
  await saveRecipe(db, { id: 'r1', name: 'Chilli', foodId: 'f1', cookedG: 2000, updatedAt: '', items: [
    { name: 'Beef mince', foodId: 'mince', amount: { grams: 500 }, kcal: 1250, protein: 130, carbs: 0, fat: 75, per: { kcal: 2.5, protein: 0.26, carbs: 0, fat: 0.15 } },
  ] }, 'now');
  const sheet = await myFoods();
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Edit recipe Chilli' }));
  const editor = await screen.findByRole('dialog', { name: 'Edit recipe' });
  const amt = await within(editor).findByLabelText('Beef mince amount (g)');
  await userEvent.clear(amt); await userEvent.type(amt, '250');
  expect(within(editor).getByText(/Whole dish: 625 kcal/)).toBeInTheDocument();
  const cooked = within(editor).getByLabelText('Cooked weight (g)');
  await userEvent.clear(cooked); await userEvent.type(cooked, '500');
  await userEvent.click(within(editor).getByRole('button', { name: 'Save recipe' }));
  await waitFor(async () => expect(await db.foods.get('f1')).toMatchObject({ kcal: 125 }));

  await userEvent.click(within(sheet).getByRole('button', { name: 'Edit recipe Chilli' }));
  const again = await screen.findByRole('dialog', { name: 'Edit recipe' });
  await within(again).findByLabelText('Beef mince amount (g)');
  await userEvent.click(within(again).getByRole('button', { name: 'Delete recipe' }));
  await userEvent.click(within(again).getByRole('button', { name: 'Tap again to delete' }));
  await waitFor(async () => expect(await db.recipes.count()).toBe(0));
  expect(await db.foods.get('f1')).toBeUndefined();
});

test('a quick double tap on Save makes one recipe', async () => {
  const sheet = await myFoods();
  await userEvent.click(within(sheet).getByRole('button', { name: 'New recipe' }));
  const editor = screen.getByRole('dialog', { name: 'New recipe' });
  await userEvent.type(within(editor).getByLabelText('Recipe name'), 'Chilli');
  await addIngredient(editor, 'Rice', '400');
  await userEvent.type(within(editor).getByLabelText('Cooked weight (g)'), '900');
  const save = within(editor).getByRole('button', { name: 'Save recipe' });
  save.click(); save.click();
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New recipe' })).not.toBeInTheDocument());
  expect(await db.recipes.count()).toBe(1);
  expect(await db.foods.where('name').equals('Chilli').count()).toBe(1);
});

test('a blank ingredient amount or an over-long name is explained and blocks saving', async () => {
  await saveRecipe(db, { id: 'r1', name: 'Chilli', foodId: 'f1', cookedG: 2000, updatedAt: '', items: [
    { name: 'Beef mince', foodId: 'mince', amount: { grams: 500 }, kcal: 1250, protein: 130, carbs: 0, fat: 75, per: { kcal: 2.5, protein: 0.26, carbs: 0, fat: 0.15 } },
  ] }, 'now');
  const sheet = await myFoods();
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Edit recipe Chilli' }));
  const editor = await screen.findByRole('dialog', { name: 'Edit recipe' });
  await userEvent.clear(await within(editor).findByLabelText('Beef mince amount (g)'));
  expect(within(editor).getByText(/enter an amount for beef mince/i)).toBeInTheDocument();
  expect(within(editor).getByRole('button', { name: 'Save recipe' })).toBeDisabled();
  await userEvent.type(within(editor).getByLabelText('Beef mince amount (g)'), '400');
  expect(within(editor).getByRole('button', { name: 'Save recipe' })).toBeEnabled();
  await userEvent.type(within(editor).getByLabelText('Recipe name'), ' with extra beans, peppers, onions and a bit of chocolate');
  expect(within(editor).getByText(/60 characters/i)).toBeInTheDocument();
  expect(within(editor).getByRole('button', { name: 'Save recipe' })).toBeDisabled();
});
