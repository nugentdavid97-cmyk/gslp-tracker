import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { getMeta, logWeight, savePhoto } from '../../data/repo';
import { resetDb, seedSettings } from '../testUtils';
import Settings from './Settings';

beforeEach(async () => { await resetDb(); await seedSettings(); });

test('Show photos is off by default and can be turned on', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByText('Profile & targets'));
  const box = screen.getByRole('checkbox', { name: /show photos/i });
  expect(box).not.toBeChecked();
  await userEvent.click(box);
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(async () => expect((await getMeta(db))?.profile?.showPhotos).toBe(true));
});

test('the backup offers to include photos, with their size, only when there are photos', async () => {
  const { unmount } = render(<MemoryRouter><Settings /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Export' });
  expect(screen.queryByRole('checkbox', { name: /include photos/i })).not.toBeInTheDocument();
  unmount();
  await logWeight(db, '2026-01-05', 90);
  await savePhoto(db, '2026-01-05', { data: new Uint8Array(1_500_000).buffer, type: 'image/jpeg', width: 10, height: 10 });
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const box = await screen.findByRole('checkbox', { name: /include photos/i });
  expect(box).not.toBeChecked();
  expect(within(box.closest('label')!).getByText(/1 photo/i)).toBeInTheDocument();
  await userEvent.click(box);
  expect(await within(box.closest('label')!).findByText(/1 photo, about 2 MB/i)).toBeInTheDocument();
});
