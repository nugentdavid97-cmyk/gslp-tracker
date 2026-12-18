import { beforeEach, expect, test } from 'vitest';
import { defaultSettings, type Override, type Session } from '../engine';
import { createDb, type GslpDb } from './db';
import { addOverride, deleteSession, getInProgress, getMeta, putSession, saveSettings } from './repo';
import { BackupError, exportData, importData } from './backup';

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

test('export stamps lastExportAt and finished count', async () => {
  await saveSettings(db, defaultSettings());
  await putSession(db, s1);
  await putSession(db, s2);
  const text = await exportData(db);
  const meta = await getMeta(db);
  expect(meta?.lastExportAt).not.toBeNull();
  expect(meta?.finishedAtLastExport).toBe(1);
  expect(JSON.parse(text)).toMatchObject({ app: 'gslp-tracker', schemaVersion: 1 });
});
