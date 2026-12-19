import Dexie from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import { defaultSettings, makeEntry, type Recipe } from '../engine';
import { buildExport, importData } from './backup';
import { createDb, type GslpDb } from './db';
import { addEntries, deleteFood, deleteRecipe, saveRecipe, saveSettings } from './repo';

let db: GslpDb;
beforeEach(async () => { db = createDb(crypto.randomUUID()); await saveSettings(db, defaultSettings()); });
const chilli = (over: Partial<Recipe> = {}): Recipe => ({
  id: 'r1', name: 'Chilli', foodId: 'f1', cookedG: 2000, updatedAt: '',
  items: [{ name: 'Mince', amount: { grams: 500 }, kcal: 1250, protein: 130, carbs: 0, fat: 75 }, { name: 'Beans', amount: { grams: 400 }, kcal: 500, protein: 30, carbs: 60, fat: 3 }],
  ...over,
});

test('saving a recipe makes its food; editing updates it but never a logged entry', async () => {
  await saveRecipe(db, chilli(), '2026-12-19T10:00:00Z');
  const food = (await db.foods.get('f1'))!;
  expect(food).toMatchObject({ name: 'Chilli', basis: 'per100g', kcal: 88, source: 'recipe', recipeId: 'r1' });
  await addEntries(db, [makeEntry(food, { grams: 350 }, '2026-12-19', 'dinner', 'e1', 'now')]);
  await saveRecipe(db, chilli({ name: 'Chilli (less beans)', cookedG: 1000 }), '2026-12-20T10:00:00Z');
  expect(await db.foods.get('f1')).toMatchObject({ name: 'Chilli (less beans)', kcal: 175 });
  expect(await db.diary.get('e1')).toMatchObject({ name: 'Chilli', kcal: 308 });
  expect(await db.recipes.count()).toBe(1);
});

test('a recipe needs a name, ingredients and a sensible cooked weight', async () => {
  await expect(saveRecipe(db, chilli({ name: '  ' }), 'now')).rejects.toThrow();
  await expect(saveRecipe(db, chilli({ items: [] }), 'now')).rejects.toThrow();
  await expect(saveRecipe(db, chilli({ cookedG: 0 }), 'now')).rejects.toThrow();
  await expect(saveRecipe(db, chilli({ cookedG: 20001 }), 'now')).rejects.toThrow();
  expect(await db.foods.count()).toBe(0);
});

test('deleting a recipe removes its food, and deleting the food removes the recipe; the diary stays', async () => {
  await saveRecipe(db, chilli(), 'now');
  await addEntries(db, [makeEntry((await db.foods.get('f1'))!, { grams: 100 }, '2026-12-19', 'lunch', 'e1', 'now')]);
  await deleteRecipe(db, 'r1');
  expect(await db.foods.count()).toBe(0);
  expect(await db.diary.count()).toBe(1);
  await saveRecipe(db, chilli(), 'now');
  await deleteFood(db, 'f1');
  expect(await db.recipes.count()).toBe(0);
});

test('backups carry recipes; an older backup without them keeps recipes whose food it has', async () => {
  await saveRecipe(db, chilli(), 'now');
  const withRecipes = (await buildExport(db)).text;
  expect(JSON.parse(withRecipes).recipes).toHaveLength(1);
  const other = createDb(crypto.randomUUID());
  await importData(other, withRecipes);
  expect(await other.recipes.get('r1')).toMatchObject({ name: 'Chilli', cookedG: 2000 });

  const old = JSON.parse(withRecipes); delete old.recipes;
  await saveRecipe(other, chilli({ id: 'r2', foodId: 'f2', name: 'Curry' }), 'now');
  await importData(other, JSON.stringify(old));
  expect((await other.recipes.toArray()).map((r) => r.id)).toEqual(['r1']);
});

test('upgrading keeps every store, photos included, and adds recipes', async () => {
  const name = crypto.randomUUID();
  const v3 = new Dexie(name);
  v3.version(1).stores({ meta: 'id', sessions: 'id, startedAt, status', overrides: 'id, at' });
  v3.version(2).stores({ weights: 'date', foods: 'id, barcode, name', diary: 'id, date', savedMeals: 'id' });
  v3.version(3).stores({ photos: 'date' });
  await v3.table('weights').put({ date: '2026-01-05', kg: 80 });
  await v3.table('photos').put({ date: '2026-01-05', data: new Uint8Array([0xff, 0xd8, 7]).buffer, type: 'image/jpeg', width: 1, height: 1, addedAt: '2026-01-05T08:00:00Z' });
  v3.close();
  const up = createDb(name);
  expect(new Uint8Array((await up.photos.get('2026-01-05'))!.data)).toEqual(new Uint8Array([0xff, 0xd8, 7]));
  expect(await up.photos.where('addedAt').above('2026-01-01').count()).toBe(1);
  expect(await up.recipes.count()).toBe(0);
});

test('restoring a v1 backup keeps the workouts-per-week target', async () => {
  const { setWeeklyTarget } = await import('./repo');
  await setWeeklyTarget(db, 5);
  const v1 = { app: 'gslp-tracker', schemaVersion: 1, exportedAt: '2026-01-01T00:00:00Z', settings: defaultSettings(), sessions: [], overrides: [] };
  await importData(db, JSON.stringify(v1));
  expect((await db.meta.get('meta'))?.weeklyTarget).toBe(5);
});
