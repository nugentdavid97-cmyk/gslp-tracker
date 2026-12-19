import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { logWeightWithPhoto, saveProfile } from '../../data/repo';
import { defaultProfile } from '../../engine';
import { localDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';

vi.mock('../photo', async (orig) => ({
  ...(await orig<typeof import('../photo')>()),
  shrinkPhoto: vi.fn(async (f: File) => {
    if (f.name === 'bad.jpg') { const { PhotoError } = await orig<typeof import('../photo')>(); throw new PhotoError(); }
    return { data: new Uint8Array([0xff, 0xd8, f.name.length]).buffer, type: 'image/jpeg', width: 960, height: 1280 };
  }),
}));

const today = localDate();
const file = (name: string) => new File([new Uint8Array(4)], name, { type: 'image/jpeg' });
beforeEach(async () => {
  await resetDb(); await seedSettings();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
const open = async () => {
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Log weight' }));
  return screen.getByRole('dialog', { name: 'Log weight' });
};

test('add a photo while logging weight; it is saved with the weigh-in', async () => {
  const sheet = await open();
  await userEvent.type(within(sheet).getByLabelText('Weight (kg)'), '80');
  await userEvent.upload(within(sheet).getByLabelText(/add photo|replace photo/i), file('a.jpg'));
  expect(await within(sheet).findByRole('img', { name: /photo for/i })).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(await db.photos.get(today)).toMatchObject({ type: 'image/jpeg', width: 960 }));
  expect(await db.weights.get(today)).toEqual({ date: today, kg: 80 });
});

test('an unreadable photo says so and nothing is saved', async () => {
  const sheet = await open();
  await userEvent.type(within(sheet).getByLabelText('Weight (kg)'), '80');
  await userEvent.upload(within(sheet).getByLabelText(/add photo|replace photo/i), file('bad.jpg'));
  expect(await within(sheet).findByText(/couldn.t read that photo/i)).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(await db.weights.count()).toBe(1));
  expect(await db.photos.count()).toBe(0);
});

test("today's photo can be replaced or removed, and stays hidden while photos are hidden", async () => {
  await logWeightWithPhoto(db, today, 80, { data: new Uint8Array([1]).buffer, type: 'image/jpeg', width: 10, height: 10 });
  let sheet = await open();
  expect(within(sheet).queryByRole('img')).not.toBeInTheDocument();
  expect(within(sheet).getByText(/today has a photo/i)).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Remove photo' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(await db.photos.count()).toBe(0));
  document.body.innerHTML = '';

  await saveProfile(db, { ...defaultProfile(), showPhotos: true });
  await logWeightWithPhoto(db, today, 80, { data: new Uint8Array([1]).buffer, type: 'image/jpeg', width: 10, height: 10 });
  sheet = await open();
  expect(await within(sheet).findByRole('img', { name: /photo for/i })).toBeInTheDocument();
  await userEvent.upload(within(sheet).getByLabelText(/add photo|replace photo/i), file('replacement.jpg'));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(new Uint8Array((await db.photos.get(today))!.data)[2]).toBe('replacement.jpg'.length));
});

test('the photo button is announced as Add photo, or Replace photo when there is one', async () => {
  const sheet = await open();
  expect(within(sheet).getByLabelText('Add photo')).toHaveAccessibleName('Add photo');
  await userEvent.upload(within(sheet).getByLabelText('Add photo'), file('a.jpg'));
  expect(await within(sheet).findByLabelText('Replace photo')).toHaveAccessibleName('Replace photo');
});

test('a sheet opened before midnight saves to the day it showed, including removing its photo', async () => {
  const { default: LogWeight } = await import('../components/LogWeight');
  await logWeightWithPhoto(db, '2026-01-05', 80, { data: new Uint8Array([1]).buffer, type: 'image/jpeg', width: 10, height: 10 });
  const weights = [{ date: '2026-01-05', kg: 80, trendKg: 80 }];
  const { rerender } = render(<LogWeight weights={weights} trendKg={80} today="2026-01-05" />);
  await userEvent.click(screen.getByRole('button', { name: 'Log weight' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
  rerender(<LogWeight weights={weights} trendKg={80} today="2026-01-06" />);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(async () => expect(await db.photos.count()).toBe(0));
  expect(await db.weights.get('2026-01-06')).toBeUndefined();
});
