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
