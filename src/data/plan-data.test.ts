import { beforeEach, expect, test } from 'vitest';
import { defaultPlan, defaultProfile, defaultSettings, type PlanConfig, type Profile, type Session } from '../engine';
import { buildExport, importData } from './backup';
import { createDb, type GslpDb } from './db';
import { completeSetup, getMeta, getPlan, logWeight, putSession, savePlan, saveProfile, saveSettings } from './repo';

let db: GslpDb;
beforeEach(() => { db = createDb(crypto.randomUUID()); });

const plan: PlanConfig = {
  mode: 'custom',
  exercises: [{ id: 'c-1', name: 'Landmine press', equipment: 'barbell' }],
  workouts: [{ id: 'w1', name: 'Push', items: [{ exerciseId: 'c-1', sets: 3, reps: 8, restSec: 120 }, { exerciseId: 'dip', sets: 3, reps: 10, restSec: 90 }] }],
};
const custom: Session = {
  kind: 'custom', id: 'c1', workoutId: 'w1', workoutName: 'Push', startedAt: '2026-01-06T10:00:00.000Z', finishedAt: '2026-01-06T11:00:00.000Z', status: 'finished',
  entries: [{ exerciseId: 'c-1', weightKg: 40, sets: [{ targetReps: 8, reps: 8, amrap: false, weightKg: 35 }, { targetReps: 8, reps: 7, amrap: false, weightKg: 40 }] }],
};
const profile: Profile = { ...defaultProfile(), name: 'Sam', theme: 'teal', bodyweightUnit: 'st', sex: 'female', dob: '1995-03-02', heightCm: 165, activity: 'moderate' };

test('a phone without a saved plan uses the GSLP preset', async () => {
  expect(await getPlan(db)).toEqual(defaultPlan());
  await saveSettings(db, defaultSettings());
  expect(await getPlan(db)).toEqual(defaultPlan());
});

test('saving a plan keeps it, and refuses a broken one', async () => {
  await saveSettings(db, defaultSettings());
  await savePlan(db, plan);
  expect(await getPlan(db)).toEqual(plan);
  await expect(savePlan(db, { ...plan, workouts: [{ id: 'w', name: '', items: [] }] })).rejects.toThrow(/plan/i);
  await expect(savePlan(db, { ...plan, workouts: [{ id: 'w', name: 'X', items: [{ exerciseId: 'dip', sets: 0, reps: 8, restSec: 90 }] }] })).rejects.toThrow(/plan/i);
});

test('profile name, colour and unit are saved and checked', async () => {
  await saveSettings(db, defaultSettings());
  await saveProfile(db, profile);
  expect((await getMeta(db))?.profile).toEqual(profile);
  await expect(saveProfile(db, { ...profile, name: 'x'.repeat(31) })).rejects.toThrow();
  await expect(saveProfile(db, { ...profile, theme: 'pink' as never })).rejects.toThrow();
});

test('finishing setup saves settings, plan, profile and the first weigh-in together', async () => {
  await completeSetup(db, { settings: defaultSettings(), plan, profile, weighIn: { date: '2026-01-05', kg: 63.5 } });
  const meta = await getMeta(db);
  expect(meta?.settings).toEqual(defaultSettings());
  expect(meta?.profile).toEqual(profile);
  expect(await getPlan(db)).toEqual(plan);
  expect(await db.weights.toArray()).toEqual([{ date: '2026-01-05', kg: 63.5 }]);
});

test('finishing setup with a bad value saves nothing', async () => {
  await expect(completeSetup(db, { settings: defaultSettings(), plan, profile, weighIn: { date: '2026-01-05', kg: 5 } })).rejects.toThrow();
  expect(await getMeta(db)).toBeUndefined();
  expect(await db.weights.count()).toBe(0);
});

test('backups carry the plan, own-plan workouts and the new profile fields', async () => {
  await completeSetup(db, { settings: defaultSettings(), plan, profile, weighIn: { date: '2026-01-05', kg: 63.5 } });
  await putSession(db, custom);
  const { text } = await buildExport(db);
  expect(JSON.parse(text).schemaVersion).toBe(3);
  const other = createDb(crypto.randomUUID());
  await importData(other, text);
  expect(await getPlan(other)).toEqual(plan);
  expect((await getMeta(other))?.profile).toEqual(profile);
  expect(await other.sessions.get('c1')).toEqual(custom);
});

test('older backups import with the GSLP preset', async () => {
  await saveSettings(db, defaultSettings());
  await logWeight(db, '2026-01-05', 80);
  const v2 = JSON.parse((await buildExport(db)).text);
  delete v2.plan;
  v2.schemaVersion = 2;
  const other = createDb(crypto.randomUUID());
  await saveSettings(other, defaultSettings());
  await savePlan(other, plan);
  await importData(other, JSON.stringify(v2));
  expect(await getPlan(other)).toEqual(defaultPlan());
  const v1 = { ...v2, schemaVersion: 1 };
  for (const k of ['profile', 'weights', 'foods', 'diary', 'savedMeals']) delete v1[k];
  await savePlan(other, plan);
  await importData(other, JSON.stringify(v1));
  expect(await getPlan(other)).toEqual(defaultPlan());
});
