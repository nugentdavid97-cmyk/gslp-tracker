import { expect, test, vi } from 'vitest';
import { lookupBarcode, mapProduct, searchFoods } from './off';

const NOW = '2026-12-18T12:00:00.000Z';
const beans = {
  product_name: 'Baked Beans', brands: 'Heinz, Kraft Heinz', serving_size: '207 g', serving_quantity: '207',
  nutriments: { 'energy-kcal_100g': 78, proteins_100g: 4.7, carbohydrates_100g: 12.5, fat_100g: 0.2 },
};

test('maps an Open Food Facts product to a per-100 g food', () => {
  expect(mapProduct('5000157024671', beans, NOW)).toEqual({
    id: 'off-5000157024671', name: 'Baked Beans', brand: 'Heinz', barcode: '5000157024671', basis: 'per100g',
    kcal: 78, protein: 4.7, carbs: 12.5, fat: 0.2, servingG: 207, servingLabel: '207 g', source: 'off', updatedAt: NOW,
  });
});

test('kcal comes from kJ when kcal is missing', () => {
  const p = { product_name: 'Crisps', nutriments: { 'energy-kj_100g': 2092, proteins_100g: 6 } };
  expect(mapProduct('1', p, NOW)).toMatchObject({ kcal: 500, protein: 6, carbs: null, fat: null });
  const q = { product_name: 'Crisps', nutriments: { energy_100g: 2092 } };
  expect(mapProduct('1', q, NOW)).toMatchObject({ kcal: 500, protein: 0 });
});

test('products with no energy, or junk, are skipped', () => {
  expect(mapProduct('1', { product_name: 'Water', nutriments: {} }, NOW)).toBeNull();
  expect(mapProduct('1', { product_name: 'X', nutriments: { 'energy-kcal_100g': 'abc' } }, NOW)).toBeNull();
  expect(mapProduct('1', null, NOW)).toBeNull();
});

test('per-serving-only products become per-serving foods', () => {
  const p = { product_name: 'Bar', serving_size: '1 bar', nutriments: { 'energy-kcal_serving': 210, proteins_serving: 20 } };
  expect(mapProduct('1', p, NOW)).toMatchObject({ basis: 'perServing', kcal: 210, protein: 20, servingLabel: '1 bar' });
});

test('an unnamed product gets a fallback name', () => {
  expect(mapProduct('1', { brands: 'Tesco', nutriments: { 'energy-kcal_100g': 100 } }, NOW)?.name).toBe('Tesco product');
  expect(mapProduct('1', { nutriments: { 'energy-kcal_100g': 100 } }, NOW)?.name).toBe('Unnamed product');
});

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

test('barcode lookup: found, not found, offline', async () => {
  const f1 = vi.fn((_u: string) => json({ status: 1, code: '5000157024671', product: beans }));
  expect((await lookupBarcode('5000157024671', f1))).toMatchObject({ name: 'Baked Beans' });
  const url = new URL(f1.mock.calls[0][0]);
  expect(url.pathname).toBe('/api/v2/product/5000157024671');
  expect(url.searchParams.get('app_name')).toBe('gslp-tracker');
  expect([...url.searchParams.keys()].sort()).toEqual(['app_name', 'fields']);

  expect(await lookupBarcode('5000000000017', () => json({ status: 0 }, 404))).toBeNull();
  expect(await lookupBarcode('5000000000017', () => Promise.reject(new TypeError('Failed to fetch')))).toBe('offline');
  expect(await lookupBarcode('5000000000017', () => json({}, 503))).toBe('offline');
});

test('barcodes that are not digits are never sent', async () => {
  const f = vi.fn((_u: string) => json({}));
  expect(await lookupBarcode('../etc', f)).toBeNull();
  expect(f).not.toHaveBeenCalled();
});

test('search uses the UK host, sends only the search words, and skips unusable products', async () => {
  const f = vi.fn((_u: string) => json({ products: [{ code: '5000157024671', ...beans }, { code: '2', product_name: 'Water', nutriments: {} }] }));
  const r = await searchFoods('  baked beans ', f);
  expect(r).toHaveLength(1);
  const url = new URL(f.mock.calls[0][0]);
  expect(url.host).toBe('uk.openfoodfacts.org');
  expect(url.searchParams.get('search_terms')).toBe('baked beans');
  expect([...url.searchParams.keys()].sort()).toEqual(['app_name', 'fields', 'json', 'page_size', 'search_simple', 'search_terms']);
  expect(await searchFoods('x', () => Promise.reject(new TypeError('offline')))).toBe('offline');
  expect(await searchFoods('   ', f)).toEqual([]);
});

test('protein given only per serving is converted to per 100 g', () => {
  const p = { product_name: 'Bar', serving_quantity: 50, nutriments: { 'energy-kcal_100g': 400, proteins_serving: 10 } };
  expect(mapProduct('1', p, NOW)).toMatchObject({ basis: 'per100g', kcal: 400, protein: 20 });
});

test('search results with the same barcode appear once', async () => {
  const f = vi.fn((_u: string) => json({ products: [{ code: '5000157024671', ...beans }, { code: '5000157024671', ...beans }] }));
  expect(await searchFoods('beans', f)).toHaveLength(1);
});

test('prepared values are kept alongside the as-sold ones when the product has them', () => {
  const pasta = { product_name: 'Fusilli', nutriments: {
    'energy-kcal_100g': 357, proteins_100g: 12, carbohydrates_100g: 71, fat_100g: 1.5,
    'energy-kcal_prepared_100g': 158, proteins_prepared_100g: 5.8, carbohydrates_prepared_100g: 30.9, fat_prepared_100g: 0.93,
  } };
  expect(mapProduct('2', pasta, NOW)).toMatchObject({ kcal: 357, protein: 12, prepared: { kcal: 158, protein: 5.8, carbs: 30.9, fat: 0.9 } });
  expect(mapProduct('5000157024671', beans, NOW)).not.toHaveProperty('prepared');
});

test('prepared values need real energy; missing prepared macros are scaled from the as-sold ones', () => {
  const zero = { product_name: 'X', nutriments: { 'energy-kcal_100g': 357, proteins_100g: 12, 'energy-kcal_prepared_100g': 0 } };
  expect(mapProduct('3', zero, NOW)).not.toHaveProperty('prepared');
  const partial = { product_name: 'Fusilli', nutriments: { 'energy-kcal_100g': 350, proteins_100g: 12, carbohydrates_100g: 70, fat_100g: 1.4, 'energy-kcal_prepared_100g': 175 } };
  expect(mapProduct('4', partial, NOW)?.prepared).toEqual({ kcal: 175, protein: 6, carbs: 35, fat: 0.7 });
});
