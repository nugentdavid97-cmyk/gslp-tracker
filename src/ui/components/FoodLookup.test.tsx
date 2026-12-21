import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { putFood } from '../../data/repo';
import Food from '../pages/Food';
import { resetDb, seedSettings } from '../testUtils';
import { makeFoodTabs, type Detector } from './FoodLookup';

const CODE = '5000157024671';
const beans = {
  product_name: 'Baked Beans', brands: 'Heinz', serving_size: '207 g', serving_quantity: 207,
  nutriments: { 'energy-kcal_100g': 78, proteins_100g: 4.7, carbohydrates_100g: 12.5, fat_100g: 0.2 },
};
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function camera() {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }, { stop }] } as unknown as MediaStream;
  return { stop, getUserMedia: vi.fn(async (_c: MediaStreamConstraints) => stream) };
}
const sees = (codes: string[]): Detector => ({ detect: vi.fn(async () => codes) });

beforeEach(async () => { await resetDb(); await seedSettings(); });

async function open(tab: 'Search' | 'Scan', deps: Parameters<typeof makeFoodTabs>[0]) {
  render(<MemoryRouter><Food extraTabs={makeFoodTabs(deps)} /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Add food to Lunch' }));
  const sheet = screen.getByRole('dialog', { name: 'Add to Lunch' });
  await userEvent.click(within(sheet).getByRole('tab', { name: tab }));
  return sheet;
}

test('search shows Open Food Facts results and saves the one you pick', async () => {
  const fetchFn = vi.fn((_u: string) => json({ products: [{ code: CODE, ...beans }] }));
  const sheet = await open('Search', { fetchFn });
  await userEvent.type(within(sheet).getByLabelText('Search foods'), 'baked beans{Enter}');
  await userEvent.click(await within(sheet).findByRole('button', { name: /Baked Beans/ }));
  expect(await within(sheet).findByLabelText('Amount (g)')).toHaveValue(207);
  expect(await db.foods.get(`off-${CODE}`)).toMatchObject({ name: 'Baked Beans', barcode: CODE });
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Lunch' }));
  await waitFor(async () => expect((await db.diary.toArray())[0]).toMatchObject({ name: 'Baked Beans', kcal: 161 }));
});

test('a barcode you have scanned before is found without the internet', async () => {
  await putFood(db, { id: 'f1', name: 'My beans', barcode: CODE, basis: 'per100g', kcal: 80, protein: 5, carbs: null, fat: null, source: 'custom', updatedAt: 'x' });
  const fetchFn = vi.fn((_u: string) => json({}));
  const { getUserMedia } = camera();
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia });
  expect(await within(sheet).findByText('My beans')).toBeInTheDocument();
  expect(within(sheet).getByLabelText('Amount (g)')).toBeInTheDocument();
  expect(fetchFn).not.toHaveBeenCalled();
  expect(getUserMedia.mock.calls[0][0]).toMatchObject({ video: { facingMode: 'environment' }, audio: false });
});

test('a new barcode is looked up, saved and goes to the amount step; the camera stops', async () => {
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: CODE, product: beans }));
  const { getUserMedia, stop } = camera();
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia });
  expect(await within(sheet).findByText('Baked Beans')).toBeInTheDocument();
  expect(within(sheet).getByLabelText('Amount (g)')).toBeInTheDocument();
  expect((await db.foods.toArray()).map((f) => f.barcode)).toEqual([CODE]);
  expect(stop).toHaveBeenCalledTimes(2);
});

test('an unknown barcode opens the new food form with the barcode kept', async () => {
  const fetchFn = vi.fn((_u: string) => json({ status: 0 }, 404));
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByText(/isn.t in Open Food Facts yet/)).toBeInTheDocument();
  await userEvent.type(within(sheet).getByLabelText('Name'), 'Market beans');
  await userEvent.type(within(sheet).getByLabelText('Calories (kcal)'), '90');
  await userEvent.type(within(sheet).getByLabelText('Protein (g)'), '5');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save food' }));
  await within(sheet).findByLabelText('Amount (g)');
  expect((await db.foods.toArray())[0]).toMatchObject({ name: 'Market beans', barcode: CODE, source: 'custom' });
});

test('with no signal you are told and can add it yourself', async () => {
  const fetchFn = vi.fn((_u: string) => Promise.reject(new TypeError('Failed to fetch')));
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByText(/can.t look this up offline/i)).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add as new food' }));
  expect(within(sheet).getByLabelText('Name')).toBeInTheDocument();
});

test('closing the sheet while scanning turns the camera off', async () => {
  const { getUserMedia, stop } = camera();
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: sees([]), getUserMedia });
  await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
  await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
});

test('a refused camera explains how to allow it', async () => {
  const getUserMedia = vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: sees([]), getUserMedia });
  expect(await within(sheet).findByText(/allow camera/i)).toBeInTheDocument();
});

test('if the scanner engine cannot start, you are told and the camera stops', async () => {
  const { getUserMedia, stop } = camera();
  const reset = vi.fn();
  const broken: Detector = { detect: vi.fn(async () => { throw new Error('wasm failed'); }), reset };
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: broken, getUserMedia, scanFailMs: 300 });
  expect(await within(sheet).findByText(/scanner couldn.t start/i, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(stop).toHaveBeenCalledTimes(2);
  expect(reset).toHaveBeenCalled();
});

test('if saving a scanned food fails you get a message, not a frozen screen', async () => {
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: CODE, product: beans }));
  const spy = vi.spyOn(db.foods, 'put').mockRejectedValueOnce(new Error('disk full'));
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByText(/couldn.t save/i)).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: 'Scan again' })).toBeInTheDocument();
  spy.mockRestore();
});

test('if saving a search result fails you get a message', async () => {
  const fetchFn = vi.fn((_u: string) => json({ products: [{ code: CODE, ...beans }] }));
  const spy = vi.spyOn(db.foods, 'put').mockRejectedValueOnce(new Error('disk full'));
  const sheet = await open('Search', { fetchFn });
  await userEvent.type(within(sheet).getByLabelText('Search foods'), 'beans{Enter}');
  await userEvent.click(await within(sheet).findByRole('button', { name: /Baked Beans/ }));
  expect(await within(sheet).findByText(/couldn.t save/i)).toBeInTheDocument();
  spy.mockRestore();
});

test('add-food tabs are proper tabs: selected tab labels the panel', async () => {
  const sheet = await open('Search', { fetchFn: vi.fn() });
  const tab = within(sheet).getByRole('tab', { name: 'Search' });
  expect(tab).toHaveAttribute('aria-selected', 'true');
  expect(tab).not.toHaveAttribute('aria-pressed');
  expect(within(sheet).getByRole('tabpanel', { name: 'Search' })).toBeInTheDocument();
});

const pasta = { product_name: 'Fusilli', nutriments: {
  'energy-kcal_100g': 357, proteins_100g: 12, carbohydrates_100g: 71, fat_100g: 1.5,
  'energy-kcal_prepared_100g': 158, proteins_prepared_100g: 5.8,
} };

test('a scanned food says its values are as sold; with prepared values you can log those instead', async () => {
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: '123456', product: pasta }));
  const sheet = await open('Scan', { fetchFn, detector: sees(['123456']), getUserMedia: camera().getUserMedia });
  const sold = await within(sheet).findByRole('button', { name: 'As sold' });
  expect(sold).toHaveAttribute('aria-pressed', 'true');
  expect(within(sheet).getByText(/357 kcal per 100 g as sold/)).toBeInTheDocument();
  expect(within(sheet).getByRole('status')).toHaveTextContent('357 kcal');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Prepared' }));
  expect(within(sheet).getByText(/158 kcal per 100 g prepared/)).toBeInTheDocument();
  await userEvent.type(within(sheet).getByLabelText('Amount (g)'), '100');
  expect(within(sheet).getByRole('status')).toHaveTextContent('158 kcal');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Lunch' }));
  await waitFor(async () => expect((await db.diary.toArray())[0]).toMatchObject({ name: 'Fusilli (prepared)', kcal: 158, protein: 5.8 }));
});

test('a scanned food without prepared values just says as sold, with no switch', async () => {
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: CODE, product: beans }));
  const sheet = await open('Scan', { fetchFn, detector: sees([CODE]), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByText(/78 kcal per 100 g as sold/)).toBeInTheDocument();
  expect(within(sheet).queryByRole('button', { name: 'Prepared' })).not.toBeInTheDocument();
});

function torchCamera(applyConstraints = vi.fn(async (_c: MediaTrackConstraints) => {})) {
  const track = { stop: vi.fn(), getCapabilities: () => ({ torch: true }), applyConstraints };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  return { applyConstraints, getUserMedia: vi.fn(async (_c: MediaStreamConstraints) => stream) };
}

test('the flash can be turned on and off while scanning when the camera has one', async () => {
  const cam = torchCamera();
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: sees([]), getUserMedia: cam.getUserMedia });
  const flash = await within(sheet).findByRole('button', { name: 'Flash' });
  expect(flash).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(flash);
  expect(cam.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: true }] });
  expect(flash).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(flash);
  expect(cam.applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: false }] });
  expect(flash).toHaveAttribute('aria-pressed', 'false');
});

test('no flash button when the camera has no flash', async () => {
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: sees([]), getUserMedia: camera().getUserMedia });
  await within(sheet).findByLabelText('Camera');
  await new Promise((r) => setTimeout(r, 50));
  expect(within(sheet).queryByRole('button', { name: 'Flash' })).not.toBeInTheDocument();
});

test('if the phone refuses to turn the flash on, it says so and you can try again', async () => {
  const apply = vi.fn(async (_c: MediaTrackConstraints) => {});
  apply.mockRejectedValueOnce(new Error('nope'));
  const cam = torchCamera(apply);
  const sheet = await open('Scan', { fetchFn: vi.fn(), detector: sees([]), getUserMedia: cam.getUserMedia });
  const flash = await within(sheet).findByRole('button', { name: 'Flash' });
  await userEvent.click(flash);
  expect(await within(sheet).findByText(/couldn.t turn the flash on/i)).toBeInTheDocument();
  expect(flash).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(flash);
  expect(flash).toHaveAttribute('aria-pressed', 'true');
  expect(within(sheet).queryByText(/couldn.t turn the flash on/i)).not.toBeInTheDocument();
});

test('switching to Prepared offers grams only and clears the dry serving amount', async () => {
  const dryServing = { ...pasta, serving_size: '75 g', serving_quantity: 75 };
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: '123456', product: dryServing }));
  const sheet = await open('Scan', { fetchFn, detector: sees(['123456']), getUserMedia: camera().getUserMedia });
  await within(sheet).findByRole('button', { name: 'As sold' });
  expect(within(sheet).getByRole('button', { name: /Servings/ })).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Prepared' }));
  expect(within(sheet).queryByRole('button', { name: /Servings/ })).not.toBeInTheDocument();
  expect(within(sheet).getByLabelText('Amount (g)')).toHaveValue(null);
  expect(within(sheet).getByRole('button', { name: 'Add to Lunch' })).toBeDisabled();
  await userEvent.type(within(sheet).getByLabelText('Amount (g)'), '200');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to Lunch' }));
  await waitFor(async () => expect((await db.diary.toArray())[0]).toMatchObject({ name: 'Fusilli (prepared)', kcal: 316, amount: { grams: 200 } }));
});

test('a food scanned before prepared values existed is refreshed from Open Food Facts when online', async () => {
  await putFood(db, { id: 'off-123456', name: 'Fusilli', barcode: '123456', basis: 'per100g', kcal: 357, protein: 12, carbs: 71, fat: 1.5, source: 'off', updatedAt: '2026-12-01T00:00:00.000Z' });
  const fetchFn = vi.fn((_u: string) => json({ status: 1, code: '123456', product: pasta }));
  const sheet = await open('Scan', { fetchFn, detector: sees(['123456']), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByRole('button', { name: 'Prepared' })).toBeInTheDocument();
  expect((await db.foods.get('off-123456'))?.prepared?.kcal).toBe(158);
});

test('an old scanned food is still found offline', async () => {
  await putFood(db, { id: 'off-123456', name: 'Fusilli', barcode: '123456', basis: 'per100g', kcal: 357, protein: 12, carbs: 71, fat: 1.5, source: 'off', updatedAt: '2026-12-01T00:00:00.000Z' });
  const fetchFn = vi.fn((_u: string) => Promise.reject(new TypeError('offline')));
  const sheet = await open('Scan', { fetchFn, detector: sees(['123456']), getUserMedia: camera().getUserMedia });
  expect(await within(sheet).findByText(/357 kcal per 100 g as sold/)).toBeInTheDocument();
});
