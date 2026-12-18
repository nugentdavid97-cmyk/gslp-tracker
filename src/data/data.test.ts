import { beforeEach, expect, test } from 'vitest';
import { defaultSettings, type Override, type Session } from '../engine';
import { createDb, type GslpDb } from './db';
import { addOverride, deleteSession, getInProgress, getMeta, putSession, saveSettings } from './repo';
import { BackupError, buildExport, importData } from './backup';
const exportData = async (d: GslpDb) => (await buildExport(d)).text;

let db: GslpDb;
beforeEach(() => { db = createDb(crypto.randomUUID()); });

const s1: Session = {
  id: 's1', templateId: 'A1', slot: 0, startedAt: '2026-01-05T10:00:00.000Z', finishedAt: '2026-01-05T11:00:00.000Z',
  status: 'finished', entries: [{ exerciseId: 'bench', weightKg: 60, sets: [{ targetReps: 5, reps: 5, amrap: false }] }],
};
const s2: Session = { ...s1, id: 's2', status: 'in_progress', finishedAt: null, startedAt: '2026-01-07T10:00:00.000Z' };
const o1: Override = { id: 'o1', exerciseId: 'squat', weightKg: 100, at: '2026-01-06T09:00:00.000Z' };

test('saving settings creates meta with no export yet', async () => {
  expect(await getMeta(db)).toBeUndefined();
  await saveSettings(db, defaultSettings());
  expect(await getMeta(db)).toMatchObject({ id: 'meta', lastExportAt: null, finishedAtLastExport: 0 });
});

test('session round-trip and in-progress lookup', async () => {
  await putSession(db, s1);
  await putSession(db, s2);
  expect(await db.sessions.get('s1')).toEqual(s1);
  expect((await getInProgress(db))?.id).toBe('s2');
  await deleteSession(db, 's2');
  expect(await getInProgress(db)).toBeUndefined();
});

test('export then import into empty db restores everything', async () => {
  await saveSettings(db, defaultSettings());
  await putSession(db, s1);
  await addOverride(db, o1);
  const text = await exportData(db);
  const other = createDb(crypto.randomUUID());
  await importData(other, text);
  expect(await other.sessions.toArray()).toEqual([s1]);
  expect(await other.overrides.toArray()).toEqual([o1]);
  expect((await getMeta(other))?.settings).toEqual(defaultSettings());
});

test('import replaces existing data', async () => {
  await saveSettings(db, defaultSettings());
  await putSession(db, s1);
  const text = await exportData(db);
  await putSession(db, { ...s1, id: 'extra' });
  await importData(db, text);
  expect((await db.sessions.toArray()).map((s) => s.id)).toEqual(['s1']);
});

test('invalid JSON is rejected and data untouched', async () => {
  await putSession(db, s1);
  await expect(importData(db, '{not json')).rejects.toThrow(BackupError);
  expect(await db.sessions.count()).toBe(1);
});

test('wrong shape is rejected and data untouched', async () => {
  await putSession(db, s1);
  await expect(importData(db, JSON.stringify({ app: 'other' }))).rejects.toThrow(BackupError);
  const bad = JSON.parse(await exportDataWithSettings());
  bad.sessions[0].entries[0].weightKg = 'heavy';
  await expect(importData(db, JSON.stringify(bad))).rejects.toThrow(BackupError);
  expect(await db.sessions.toArray()).toEqual([s1]);
});

async function exportDataWithSettings(): Promise<string> {
  const d = createDb(crypto.randomUUID());
  await saveSettings(d, defaultSettings());
  await putSession(d, s1);
  return exportData(d);
}


test('building an export does not mark a backup as taken', async () => {
  const { buildExport, markExported } = await import('./backup');
  await saveSettings(db, defaultSettings());
  await putSession(db, s1);
  const built = await buildExport(db);
  expect(JSON.parse(built.text)).toMatchObject({ app: 'gslp-tracker' });
  expect((await getMeta(db))?.lastExportAt).toBeNull();
  await markExported(db, built);
  expect(await getMeta(db)).toMatchObject({ lastExportAt: built.exportedAt, finishedAtLastExport: 1 });
});

test('settings that would not restore are refused on save', async () => {
  const s = defaultSettings();
  const bad = { ...s, equipment: { ...s.equipment, barbell: { kind: 'barbell' as const, barKg: 20, plates: [{ kg: 0, pairs: 1 }] } } };
  await expect(saveSettings(db, bad)).rejects.toThrow(/plate/i);
  expect(await getMeta(db)).toBeUndefined();
});

test('starting a session twice at once creates only one', async () => {
  const { startSession } = await import('./repo');
  const results = await Promise.all([startSession(db, () => s2), startSession(db, () => ({ ...s2, id: 'dupe' }))]);
  expect(await db.sessions.where('status').equals('in_progress').count()).toBe(1);
  expect(results[0].id).toBe(results[1].id);
});

test('concurrent entry updates are both kept', async () => {
  const { updateEntry } = await import('./repo');
  const two: Session = { ...s2, entries: [s2.entries[0], { exerciseId: 'row', weightKg: 50, sets: [{ targetReps: 5, reps: null, amrap: false }] }] };
  await putSession(db, two);
  await Promise.all([
    updateEntry(db, 's2', 0, (e) => ({ ...e, weightKg: 55 })),
    updateEntry(db, 's2', 1, (e) => ({ ...e, sets: [{ ...e.sets[0], reps: 5 }] })),
  ]);
  const got = await db.sessions.get('s2');
  expect(got?.entries[0].weightKg).toBe(55);
  expect(got?.entries[1].sets[0].reps).toBe(5);
});
