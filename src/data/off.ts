import type { Food } from '../engine';

/**
 * Open Food Facts: free, public, no key. Only a barcode or search words are ever sent,
 * plus app_name so OFF can see which app is calling. Never anything about the user.
 */
const APP = 'gslp-tracker';
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity';
type FetchFn = (url: string) => Promise<Response>;

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

export function mapProduct(code: string, p: unknown, now: string = new Date().toISOString()): Food | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const n = (o.nutriments && typeof o.nutriments === 'object' ? o.nutriments : {}) as Record<string, unknown>;

  const kj100 = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
  const kcal100 = num(n['energy-kcal_100g']) ?? (kj100 === null ? null : kj100 / 4.184);
  const kjServ = num(n['energy-kj_serving']) ?? num(n['energy_serving']);
  const kcalServ = num(n['energy-kcal_serving']) ?? (kjServ === null ? null : kjServ / 4.184);
  const per100 = kcal100 !== null;
  if (!per100 && kcalServ === null) return null;
  const sfx = per100 ? '_100g' : '_serving';
  const servingQty = num(o.serving_quantity);
  const macro = (k: string) => {
    const v = num(n[k + sfx]);
    if (v !== null) return r1(v);
    // Some products list a macro only per serving; convert it when the serving weight is known.
    const s = per100 && servingQty ? num(n[k + '_serving']) : null;
    return s === null ? null : r1((s * 100) / (servingQty as number));
  };

  // Values for the product made up or cooked, when the label gives them (e.g. pasta, soup powder).
  const kjPrep = num(n['energy-kj_prepared' + sfx]) ?? num(n['energy_prepared' + sfx]);
  const kcalPrep = num(n['energy-kcal_prepared' + sfx]) ?? (kjPrep === null ? null : kjPrep / 4.184);
  // A prepared macro the label leaves out is scaled from the as-sold one by the energy ratio.
  const ratio = kcalPrep !== null && kcal100 !== null && per100 ? kcalPrep / kcal100 : kcalPrep !== null && kcalServ ? kcalPrep / kcalServ : null;
  const prepMacro = (k: string) => {
    const v = num(n[k + '_prepared' + sfx]);
    if (v !== null) return r1(v);
    const sold = macro(k);
    return sold === null || ratio === null ? null : r1(sold * ratio);
  };
  const prepared = kcalPrep !== null && kcalPrep > 0
    ? { kcal: Math.round(kcalPrep), protein: prepMacro('proteins') ?? 0, carbs: prepMacro('carbohydrates'), fat: prepMacro('fat') }
    : null;

  const brand = typeof o.brands === 'string' ? o.brands.split(',')[0].trim() : '';
  const name = (typeof o.product_name === 'string' && o.product_name.trim()) || (brand ? `${brand} product` : 'Unnamed product');
  const servingG = num(o.serving_quantity);
  const servingLabel = typeof o.serving_size === 'string' && o.serving_size.trim() ? o.serving_size.trim() : undefined;

  return {
    id: `off-${code}`, name, ...(brand ? { brand } : {}), barcode: code,
    basis: per100 ? 'per100g' : 'perServing',
    kcal: Math.round((per100 ? kcal100 : kcalServ) as number),
    protein: macro('proteins') ?? 0, carbs: macro('carbohydrates'), fat: macro('fat'),
    ...(servingG ? { servingG } : {}), ...(servingLabel ? { servingLabel } : {}),
    ...(prepared ? { prepared } : {}),
    source: 'off', updatedAt: now,
  };
}

/** A product for this barcode, null if OFF doesn't know it, or 'offline' if it couldn't be asked. */
export async function lookupBarcode(code: string, fetchFn: FetchFn = (u) => fetch(u)): Promise<Food | null | 'offline'> {
  if (!/^\d{6,14}$/.test(code)) return null;
  const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${code}`);
  url.searchParams.set('fields', FIELDS);
  url.searchParams.set('app_name', APP);
  let res: Response;
  try {
    res = await fetchFn(url.toString());
  } catch {
    return 'offline';
  }
  if (res.status === 404) return null;
  if (!res.ok) return 'offline';
  try {
    const body = (await res.json()) as { status?: number; product?: unknown };
    return body.status === 1 ? mapProduct(code, body.product) : null;
  } catch {
    return 'offline';
  }
}

export async function searchFoods(q: string, fetchFn: FetchFn = (u) => fetch(u)): Promise<Food[] | 'offline'> {
  const terms = q.trim();
  if (!terms) return [];
  const url = new URL('https://uk.openfoodfacts.org/cgi/search.pl');
  url.searchParams.set('search_terms', terms);
  url.searchParams.set('search_simple', '1');
  url.searchParams.set('json', '1');
  url.searchParams.set('page_size', '20');
  url.searchParams.set('fields', FIELDS);
  url.searchParams.set('app_name', APP);
  try {
    const res = await fetchFn(url.toString());
    if (!res.ok) return 'offline';
    const body = (await res.json()) as { products?: { code?: unknown }[] };
    return (body.products ?? [])
      .map((p) => (typeof p.code === 'string' && p.code ? mapProduct(p.code, p) : null))
      .filter((f): f is Food => f !== null)
      .filter((f, i, all) => all.findIndex((g) => g.id === f.id) === i);
  } catch {
    return 'offline';
  }
}
