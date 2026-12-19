import { beforeEach, expect, test } from 'vitest';
import { defaultSettings } from '../engine';
import { buildExport, importData, photoCount, photosSize } from './backup';
import { createDb, type GslpDb } from './db';
import { logWeight, savePhoto, saveSettings } from './repo';

let db: GslpDb;
const bytes = (n: number, first = 0xff) => { const a = new Uint8Array(n); a[0] = first; a[1] = 0xd8; a[2] = 0xff; for (let i = 3; i < n; i++) a[i] = i % 251; return a; };
const pic = (n = 300) => ({ data: bytes(n).buffer, type: 'image/jpeg', width: 960, height: 1280 });
beforeEach(async () => {
  db = createDb(crypto.randomUUID());
  await saveSettings(db, defaultSettings());
  await logWeight(db, '2026-01-05', 90);
  await logWeight(db, '2026-01-12', 89);
  await savePhoto(db, '2026-01-05', pic());
});
const fresh = async () => { const d = createDb(crypto.randomUUID()); await saveSettings(d, defaultSettings()); return d; };

test('photos are left out of a backup unless asked for', async () => {
  const file = JSON.parse((await buildExport(db)).text);
  expect(file.schemaVersion).toBe(3);
  expect(file.photos).toBeUndefined();
});

test('a backup with photos restores them byte for byte', async () => {
  const text = (await buildExport(db, { includePhotos: true })).text;
  expect(JSON.parse(text).photos[0]).toMatchObject({ date: '2026-01-05', width: 960, height: 1280 });
  const other = await fresh();
  await importData(other, text);
  const p = await other.photos.get('2026-01-05');
  expect(new Uint8Array(p!.data)).toEqual(bytes(300));
  expect(p!.type).toBe('image/jpeg');
});

test('restoring a backup without photos keeps the photos on the phone', async () => {
  const text = (await buildExport(db)).text;
  await savePhoto(db, '2026-01-12', pic(50));
  await importData(db, text);
  expect((await db.photos.toCollection().primaryKeys()).sort()).toEqual(['2026-01-05', '2026-01-12']);
});

test('restoring a backup with photos replaces the phone photos, dropping any without a weigh-in', async () => {
  const file = JSON.parse((await buildExport(db, { includePhotos: true })).text);
  file.photos.push({ ...file.photos[0], date: '2026-03-01' });
  const other = await fresh();
  await logWeight(other, '2026-02-02', 80);
  await savePhoto(other, '2026-02-02', pic());
  await importData(other, JSON.stringify(file));
  expect(await other.photos.toCollection().primaryKeys()).toEqual(['2026-01-05']);
});

test('photos that are not JPEG or are too big are refused', async () => {
  const file = JSON.parse((await buildExport(db, { includePhotos: true })).text);
  const png = { ...file, photos: [{ ...file.photos[0], data: btoa('\x89PNG\r\n\x1a\nxxxx') }] };
  await expect(importData(await fresh(), JSON.stringify(png))).rejects.toThrow(/photos/);
  const huge = { ...file, photos: [{ ...file.photos[0], data: '/9j/' + 'A'.repeat(2_800_000) }] };
  await expect(importData(await fresh(), JSON.stringify(huge))).rejects.toThrow(/photos/);
});

test('an older v3 backup without a photos field still imports', async () => {
  const file = JSON.parse((await buildExport(db)).text);
  delete file.photos;
  await expect(importData(await fresh(), JSON.stringify(file))).resolves.toBeUndefined();
});

test('the size of the photos is estimated for the export switch', async () => {
  await savePhoto(db, '2026-01-12', pic(700));
  expect(await photosSize(db)).toEqual({ count: 2, bytes: 1000 });
});

test('photos kept without a weigh-in are not counted or exported', async () => {
  await savePhoto(db, '2026-01-12', pic(700));
  await db.weights.delete('2026-01-12'); // e.g. after restoring an older backup
  expect(await photoCount(db)).toBe(1);
  expect(await photosSize(db)).toEqual({ count: 1, bytes: 300 });
  expect(JSON.parse((await buildExport(db, { includePhotos: true })).text).photos.map((p: { date: string }) => p.date)).toEqual(['2026-01-05']);
});
