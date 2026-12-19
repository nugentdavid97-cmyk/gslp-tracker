import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { buildExport, importData, markExported, newPhotoCount } from '../../data/backup';
import { db } from '../../data/db';
import { getMeta, logWeightWithPhoto } from '../../data/repo';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';

const pic = { data: new Uint8Array([0xff, 0xd8, 0xff]).buffer, type: 'image/jpeg', width: 10, height: 10 };
const addPhotos = async (n: number, from = 1) => {
  for (let i = from; i < from + n; i++) await logWeightWithPhoto(db, `2026-01-${String(i).padStart(2, '0')}`, 80, pic);
};
beforeEach(async () => { await resetDb(); await seedSettings(); });

test('new photos are counted since the last backup that included photos', async () => {
  await addPhotos(3);
  expect(await newPhotoCount(db)).toBe(3);
  await markExported(db, await buildExport(db)); // without photos: still not backed up
  expect(await newPhotoCount(db)).toBe(3);
  await markExported(db, await buildExport(db, { includePhotos: true }));
  expect((await getMeta(db))?.photosExportedAt).toBeTruthy();
  expect(await newPhotoCount(db)).toBe(0);
  await new Promise((r) => setTimeout(r, 5));
  await logWeightWithPhoto(db, '2026-01-02', 80, pic); // replacing a photo makes it new again
  expect(await newPhotoCount(db)).toBe(1);
});

test('restoring a backup with photos does not ask for another backup straight away', async () => {
  await addPhotos(6);
  const text = (await buildExport(db, { includePhotos: true })).text;
  await importData(db, text);
  expect(await newPhotoCount(db)).toBe(0);
});

test('Home asks for a photo backup at 5 new photos, not before', async () => {
  await addPhotos(4);
  const { unmount } = render(<MemoryRouter><Dashboard /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Log weight' });
  expect(screen.queryByText(/aren.t in a backup/i)).not.toBeInTheDocument();
  unmount();
  await addPhotos(1, 5);
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  expect(await screen.findByText(/5 photos aren.t in a backup/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /back up photos/i })).toHaveAttribute('href', '/settings');
});
