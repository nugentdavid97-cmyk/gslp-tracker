import Dexie from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import { defaultProfile, defaultSettings, type DiaryEntry, type Food, type Profile, type SavedMeal, type Session } from '../engine';
import { BackupError, buildExport, importData } from './backup';
import { createDb, type GslpDb } from './db';
import {
  addEntries, addSavedMeal, copyMeal, deleteDiaryEntry, deleteWeight, findFoodByBarcode, getMeta, logWeight,
  putDiaryEntry, putFood, putSavedMeal, putSession, saveProfile, saveSettings,
} from './repo';

let db: GslpDb;
beforeEach(() => { db = createDb(crypto.randomUUID()); });

const session: Session = {
  id: 's1', templateId: 'A1', slot: 0, startedAt: '2026-01-05T10:00:00.000Z', finishedAt: '2026-01-05T11:00:00.000Z',
  status: 'finished', entries: [{ exerciseId: 'bench', weightKg: 60, sets: [{ targetReps: 5, reps: 5, amrap: false }] }],
};
const food: Food = { id: 'f1', name: 'Oats', barcode: '5000000000001', basis: 'per100g', kcal: 375, protein: 12, carbs: 60, fat: 8, source: 'off', updatedAt: '2026-01-01T00:00:00.000Z' };
const entry = (id: string, meal: DiaryEntry['meal'] = 'breakfast', date = '2026-01-05'): DiaryEntry => ({
  id, date, meal, name: 'Oats', foodId: 'f1', amount: { grams: 80 }, kcal: 300, protein: 9.6, carbs: 48, fat: 6.4, createdAt: '2026-01-05T08:00:00.000Z',
});
const profile: Profile = { ...defaultProfile(), sex: 'male', dob: '2001-06-01', heightCm: 182.9, activity: 'light' };
let n = 0;
const ids = () => `new${++n}`;

test('upgrading a phone with v1 data keeps every workout and setting', async () => {
  const name = crypto.randomUUID();
  const v1 = new Dexie(name);
  v1.version(1).stores({ meta: 'id', sessions: 'id, startedAt, status', overrides: 'id, at' });
  await v1.table('meta').put({ id: 'meta', settings: defaultSettings(), lastExportAt: null, finishedAtLastExport: 0 });
  await v1.table('sessions').put(session);
  await v1.table('overrides').put({ id: 'o1', exerciseId: 'squat', weightKg: 100, at: '2026-01-06T09:00:00.000Z' });
  v1.close();

  const v2 = createDb(name);
  expect(await v2.sessions.toArray()).toEqual([session]);
  expect(await v2.overrides.count()).toBe(1);
  expect((await getMeta(v2))?.settings).toEqual(defaultSettings());
  expect(await v2.weights.count()).toBe(0);
  await logWeight(v2, '2026-01-07', 140);
  expect(await v2.weights.get('2026-01-07')).toEqual({ date: '2026-01-07', kg: 140 });
});

test('logging a weight on the same day replaces it; delete removes it', async () => {
  await logWeight(db, '2026-01-05', 140.2);
  await logWeight(db, '2026-01-05', 139.8);
  expect(await db.weights.toArray()).toEqual([{ date: '2026-01-05', kg: 139.8 }]);
  await deleteWeight(db, '2026-01-05');
  expect(await db.weights.count()).toBe(0);
});

test('weights outside a sane range are refused', async () => {
  await expect(logWeight(db, '2026-01-05', 0)).rejects.toThrow();
  await expect(logWeight(db, '2026-01-05', Number.NaN)).rejects.toThrow();
});

test('profile is saved on meta and validated', async () => {
  await expect(saveProfile(db, profile)).rejects.toThrow(); // no settings yet
  await saveSettings(db, defaultSettings());
  await saveProfile(db, profile);
  expect((await getMeta(db))?.profile).toEqual(profile);
  await expect(saveProfile(db, { ...profile, heightCm: -5 })).rejects.toThrow();
});

test('foods are found by barcode', async () => {
  await putFood(db, food);
  expect((await findFoodByBarcode(db, '5000000000001'))?.id).toBe('f1');
  expect(await findFoodByBarcode(db, '123')).toBeUndefined();
});

test('diary entries add, edit and delete', async () => {
  await addEntries(db, [entry('e1'), entry('e2', 'lunch')]);
  await putDiaryEntry(db, { ...entry('e1'), kcal: 150 });
  await deleteDiaryEntry(db, 'e2');
  expect(await db.diary.toArray()).toEqual([{ ...entry('e1'), kcal: 150 }]);
});

test('copying a meal makes new entries with the same snapshot', async () => {
  await addEntries(db, [entry('e1'), entry('e2'), entry('e3', 'lunch')]);
  await copyMeal(db, '2026-01-05', 'breakfast', '2026-01-06', ids, '2026-01-06T07:00:00.000Z');
  const copied = await db.diary.where('date').equals('2026-01-06').toArray();
  expect(copied).toHaveLength(2);
  expect(copied.every((c) => c.meal === 'breakfast' && c.kcal === 300 && !['e1', 'e2'].includes(c.id))).toBe(true);
  expect(await db.diary.where('date').equals('2026-01-05').count()).toBe(3);
});

test('a saved meal adds its items with their snapshots, even after the food changes', async () => {
  const { id: _id, date: _d, meal: _m, createdAt: _c, ...item } = entry('e1');
  const m: SavedMeal = { id: 'm1', name: 'Usual breakfast', items: [item] };
  await putSavedMeal(db, m);
  await putFood(db, { ...food, kcal: 999 });
  await addSavedMeal(db, m, '2026-01-09', 'dinner', ids, '2026-01-09T18:00:00.000Z');
  const added = await db.diary.where('date').equals('2026-01-09').toArray();
  expect(added).toHaveLength(1);
  expect(added[0]).toMatchObject({ meal: 'dinner', kcal: 300, name: 'Oats' });
});

test('a backup restores bodyweight, food and profile too', async () => {
  await saveSettings(db, defaultSettings());
  await saveProfile(db, profile);
  await putSession(db, session);
  await logWeight(db, '2026-01-05', 140);
  await putFood(db, food);
  await addEntries(db, [entry('e1')]);
  const { id: _id, date: _d, meal: _m, createdAt: _c, ...item } = entry('e1');
  await putSavedMeal(db, { id: 'm1', name: 'Usual', items: [item] });
  const { text } = await buildExport(db);
  expect(JSON.parse(text).schemaVersion).toBe(3);

  const other = createDb(crypto.randomUUID());
  await importData(other, text);
  expect((await getMeta(other))?.profile).toEqual(profile);
  expect(await other.sessions.toArray()).toEqual([session]);
  expect(await other.weights.toArray()).toEqual([{ date: '2026-01-05', kg: 140 }]);
  expect(await other.foods.toArray()).toEqual([food]);
  expect(await other.diary.toArray()).toEqual([entry('e1')]);
  expect(await other.savedMeals.count()).toBe(1);
});

test('an old v1 backup restores workouts and keeps your food, weigh-ins and profile', async () => {
  await saveSettings(db, defaultSettings());
  await saveProfile(db, profile);
  await logWeight(db, '2026-01-05', 140);
  await addEntries(db, [entry('e1')]);
  const v1File = { app: 'gslp-tracker', schemaVersion: 1, exportedAt: '2026-01-01T00:00:00.000Z', settings: defaultSettings(), sessions: [session], overrides: [] };
  await importData(db, JSON.stringify(v1File));
  expect(await db.sessions.toArray()).toEqual([session]);
  expect(await db.weights.count()).toBe(1);
  expect(await db.diary.count()).toBe(1);
  expect((await getMeta(db))?.profile).toEqual(profile);
});

test('a v2 backup with a broken diary entry is refused and nothing changes', async () => {
  await saveSettings(db, defaultSettings());
  await logWeight(db, '2026-01-05', 140);
  const { text } = await buildExport(db);
  const bad = JSON.parse(text);
  bad.diary = [{ id: 'x', meal: 'brunch' }];
  await expect(importData(db, JSON.stringify(bad))).rejects.toThrow(BackupError);
  expect(await db.weights.count()).toBe(1);
});

test('copyDay copies every meal to the new day with fresh ids', async () => {
  const { copyDay, addEntries } = await import('./repo');
  const e = (id: string, meal: 'breakfast' | 'dinner') => ({ id, date: '2026-12-20', meal, name: id, amount: { grams: 1 }, kcal: 1, protein: 0, carbs: null, fat: null, createdAt: 'x' });
  await addEntries(db, [e('a', 'breakfast'), e('b', 'dinner')]);
  let n = 0;
  await copyDay(db, '2026-12-20', '2026-12-21', () => `new${++n}`, 'now');
  const copied = await db.diary.where('date').equals('2026-12-21').toArray();
  expect(copied.map((c) => [c.id, c.meal, c.name]).sort()).toEqual([['new1', 'breakfast', 'a'], ['new2', 'dinner', 'b']].sort());
});

test('copying yesterday into a day or meal that already has food does nothing (no doubles)', async () => {
  const { copyDay, copyMeal, addEntries } = await import('./repo');
  const e = (id: string, date: string, meal: 'breakfast' | 'dinner') => ({ id, date, meal, name: id, amount: { grams: 1 }, kcal: 1, protein: 0, carbs: null, fat: null, createdAt: 'x' });
  await addEntries(db, [e('a', '2026-12-20', 'breakfast'), e('b', '2026-12-20', 'dinner')]);
  let n = 0; const id = () => `n${++n}`;
  await copyDay(db, '2026-12-20', '2026-12-21', id, 'now');
  await copyDay(db, '2026-12-20', '2026-12-21', id, 'now');
  await copyMeal(db, '2026-12-20', 'breakfast', '2026-12-21', id, 'now', { onlyIfEmpty: true });
  expect(await db.diary.where('date').equals('2026-12-21').count()).toBe(2);
  // The ⋯ menu's Copy to still adds to a day that has food.
  await copyMeal(db, '2026-12-20', 'breakfast', '2026-12-21', id, 'now');
  expect(await db.diary.where('date').equals('2026-12-21').count()).toBe(3);
});
