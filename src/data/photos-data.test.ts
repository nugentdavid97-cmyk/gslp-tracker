import Dexie from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import { defaultSettings } from '../engine';
import { createDb, type GslpDb } from './db';
import { deletePhoto, deleteWeight, logWeight, logWeightWithPhoto, savePhoto, saveSettings } from './repo';

let db: GslpDb;
beforeEach(async () => { db = createDb(crypto.randomUUID()); await saveSettings(db, defaultSettings()); });
const jpeg = (n = 1) => ({ data: new Uint8Array([0xff, 0xd8, n]).buffer, type: 'image/jpeg', width: 800, height: 1280 });

test('a photo needs a weigh-in on the same day', async () => {
  await expect(savePhoto(db, '2026-01-05', jpeg())).rejects.toThrow(/weigh-in/i);
  await logWeight(db, '2026-01-05', 80);
  await savePhoto(db, '2026-01-05', jpeg());
  const p = await db.photos.get('2026-01-05');
  expect(p).toMatchObject({ date: '2026-01-05', type: 'image/jpeg', width: 800, height: 1280 });
  expect(new Uint8Array(p!.data)).toEqual(new Uint8Array([0xff, 0xd8, 1]));
});

test('re-logging the weight keeps the photo; the weight and photo can be saved together', async () => {
  await logWeightWithPhoto(db, '2026-01-05', 80, jpeg(1));
  await logWeightWithPhoto(db, '2026-01-05', 79.5, undefined); // keep
  expect(await db.weights.get('2026-01-05')).toEqual({ date: '2026-01-05', kg: 79.5 });
  expect(new Uint8Array((await db.photos.get('2026-01-05'))!.data)[2]).toBe(1);
  await logWeight(db, '2026-01-05', 79.4);
  expect(await db.photos.count()).toBe(1);
  await logWeightWithPhoto(db, '2026-01-05', 79.4, jpeg(2)); // replace
  expect(new Uint8Array((await db.photos.get('2026-01-05'))!.data)[2]).toBe(2);
  await logWeightWithPhoto(db, '2026-01-05', 79.4, null); // remove
  expect(await db.photos.count()).toBe(0);
});

test('a bad weight saves neither the weight nor the photo', async () => {
  await expect(logWeightWithPhoto(db, '2026-01-05', 5, jpeg())).rejects.toThrow();
  expect(await db.weights.count()).toBe(0);
  expect(await db.photos.count()).toBe(0);
});

test('deleting a weigh-in or a photo', async () => {
  await logWeightWithPhoto(db, '2026-01-05', 80, jpeg());
  await deletePhoto(db, '2026-01-05');
  expect(await db.photos.count()).toBe(0);
  expect(await db.weights.count()).toBe(1);
  await savePhoto(db, '2026-01-05', jpeg());
  await deleteWeight(db, '2026-01-05');
  expect(await db.weights.count()).toBe(0);
  expect(await db.photos.count()).toBe(0);
});

test('upgrading a phone keeps all its data and adds the photos store', async () => {
  const name = crypto.randomUUID();
  const v2 = new Dexie(name);
  v2.version(1).stores({ meta: 'id', sessions: 'id, startedAt, status', overrides: 'id, at' });
  v2.version(2).stores({ weights: 'date', foods: 'id, barcode, name', diary: 'id, date', savedMeals: 'id' });
  await v2.table('weights').put({ date: '2026-01-05', kg: 80 });
  await v2.table('meta').put({ id: 'meta', settings: defaultSettings(), lastExportAt: null, finishedAtLastExport: 0 });
  v2.close();
  const up = createDb(name);
  expect(await up.weights.count()).toBe(1);
  expect(await up.meta.count()).toBe(1);
  expect(await up.photos.count()).toBe(0);
});
