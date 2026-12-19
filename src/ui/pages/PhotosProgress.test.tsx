import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { logWeight, saveProfile, savePhoto } from '../../data/repo';
import { defaultProfile } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Progress from './Progress';

const pic = { data: new Uint8Array([0xff, 0xd8]).buffer, type: 'image/jpeg', width: 960, height: 1280 };
let made = 0, revoked = 0;
beforeEach(async () => {
  await resetDb(); await seedSettings();
  made = 0; revoked = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++made}`);
  URL.revokeObjectURL = vi.fn(() => { revoked++; });
  await logWeight(db, '2026-01-05', 90);
  await logWeight(db, '2026-01-12', 89);
  await logWeight(db, '2026-01-19', 88);
  await logWeight(db, '2026-01-26', 87.5);
  await savePhoto(db, '2026-01-05', pic);
  await savePhoto(db, '2026-01-26', pic);
});
const show = (extra = {}) => saveProfile(db, { ...defaultProfile(), showPhotos: true, ...extra });
const open = async () => {
  const r = render(<MemoryRouter><Progress /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Bodyweight' }));
  return r;
};

test('photos stay hidden until Show photos is on', async () => {
  const { container } = await open();
  expect(await screen.findByText(/progress photos are hidden/i)).toBeInTheDocument();
  expect(container.querySelectorAll('circle.photo-dot')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: /view photo/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Compare photos' })).not.toBeInTheDocument();
});

test('with photos on: markers, View buttons, and a viewer that skips check-ins without photos', async () => {
  await show();
  const { container } = await open();
  await waitFor(() => expect(container.querySelectorAll('circle.photo-dot')).toHaveLength(2));
  await userEvent.click(screen.getByRole('button', { name: 'View photo for 5 Jan' }));
  const viewer = screen.getByRole('dialog', { name: 'Progress photo' });
  expect(await within(viewer).findByRole('img', { name: /progress photo, mon 5 jan, 90 kg/i })).toBeInTheDocument();
  expect(within(viewer).getByRole('button', { name: 'Previous photo' })).toBeDisabled();
  await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }));
  expect(await within(viewer).findByRole('img', { name: /mon 26 jan, 87\.5 kg/i })).toBeInTheDocument();
  expect(within(viewer).getByRole('button', { name: 'Next photo' })).toBeDisabled();
});

test('tapping the chart near a photo check-in offers View photo', async () => {
  await show();
  const { container } = await open();
  const svg = container.querySelector('svg[role="img"]') as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 340, height: 180, right: 340, bottom: 180, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.pointerDown(svg, { clientX: 330, clientY: 50, pointerType: 'touch' });
  fireEvent.pointerLeave(svg, { pointerType: 'touch' });
  await userEvent.click(await screen.findByRole('button', { name: 'View photo' }));
  expect(await screen.findByRole('img', { name: /mon 26 jan/i })).toBeInTheDocument();
});

test('compare shows two photos and the weight change, in lb for stone', async () => {
  await show({ bodyweightUnit: 'st' });
  await open();
  await userEvent.click(await screen.findByRole('button', { name: 'Compare photos' }));
  const cmp = screen.getByRole('dialog', { name: 'Compare photos' });
  await waitFor(() => expect(within(cmp).getAllByRole('img')).toHaveLength(2));
  expect(within(cmp).getByText(/mon 26 jan vs mon 5 jan: −5\.5 lb/i)).toBeInTheDocument();
  await userEvent.selectOptions(within(cmp).getByLabelText('Right photo'), '2026-01-05');
  expect(within(cmp).getByText(/same day/i)).toBeInTheDocument();
});

test('a photo can be removed from the viewer (tap twice), and photo URLs are let go', async () => {
  await show();
  await open();
  await userEvent.click(await screen.findByRole('button', { name: 'View photo for 26 Jan' }));
  const viewer = screen.getByRole('dialog', { name: 'Progress photo' });
  await within(viewer).findByRole('img');
  await userEvent.click(within(viewer).getByRole('button', { name: 'Remove photo' }));
  await userEvent.click(within(viewer).getByRole('button', { name: 'Tap again to remove' }));
  await waitFor(async () => expect(await db.photos.count()).toBe(1));
  expect(await db.weights.count()).toBe(4);
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Progress photo' })).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(revoked).toBe(made);
});

test('closing Compare opened from a photo goes back to that photo', async () => {
  await show();
  await open();
  await userEvent.click(await screen.findByRole('button', { name: 'View photo for 26 Jan' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Progress photo' })).getByRole('button', { name: 'Compare' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Compare photos' })).getByRole('button', { name: 'Close' }));
  const viewer = await screen.findByRole('dialog', { name: 'Progress photo' });
  expect(await within(viewer).findByRole('img', { name: /mon 26 jan/i })).toBeInTheDocument();
});

test('Progress opens on Bodyweight', async () => {
  render(<MemoryRouter><Progress /></MemoryRouter>);
  expect(await screen.findByRole('button', { name: 'Bodyweight' })).toHaveAttribute('aria-pressed', 'true');
});
