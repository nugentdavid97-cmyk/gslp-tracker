export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'very';

export const ACTIVITY: Record<Activity, { label: string; hint: string; factor: number }> = {
  sedentary: { label: 'Sedentary', hint: 'Desk job, little walking, no training', factor: 1.2 },
  light: { label: 'Lightly active', hint: 'Desk job plus 3 lifting sessions a week', factor: 1.375 },
  moderate: { label: 'Moderately active', hint: 'On your feet a lot, or training 4–5 days', factor: 1.55 },
  very: { label: 'Very active', hint: 'Physical job plus hard training most days', factor: 1.725 },
};

export const THEME_IDS = ['red', 'orange', 'green', 'teal', 'blue', 'purple'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface Profile {
  name?: string;
  theme?: ThemeId;
  bodyweightUnit?: 'kg' | 'st';
  /** Progress photos are hidden unless this is on. */
  showPhotos?: boolean;
  sex?: Sex;
  dob?: string;
  heightCm?: number;
  activity?: Activity;
  rateKgPerWeek: number;
  proteinPerKg: number;
  /** A calorie target you accepted from your own logs; only used while the weekly rate is still `rate`. */
  kcalTarget?: { kcal: number; on: string; rate: number };
  /** The day you last accepted or dismissed a suggested target. */
  adaptSeenOn?: string;
}

export const defaultProfile = (): Profile => ({ rateKgPerWeek: 0.5, proteinPerKg: 1.2 });

/** Whole years between a 'YYYY-MM-DD' birth date and a 'YYYY-MM-DD' day. */
export function ageOn(dob: string, today: string): number {
  const [y1, m1, d1] = dob.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}

/** Mifflin-St Jeor resting energy, kcal/day. */
export const bmr = ({ sex, kg, cm, age }: { sex: Sex; kg: number; cm: number; age: number }): number =>
  10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);

export const KCAL_PER_KG = 7700;
const round10 = (n: number) => Math.round(n / 10) * 10;
const round5 = (n: number) => Math.round(n / 5) * 5;

export interface Targets { bmr: number; maintenance: number; calories: number; protein: number; capped: boolean; adjusted: boolean }

export function targets(p: Profile, trendKg: number | null, today: string): Targets | null {
  if (!p.sex || !p.dob || !p.heightCm || !p.activity || trendKg === null) return null;
  const b = bmr({ sex: p.sex, kg: trendKg, cm: p.heightCm, age: ageOn(p.dob, today) });
  const maintenance = b * ACTIVITY[p.activity].factor;
  const deficit = (p.rateKgPerWeek * KCAL_PER_KG) / 7;
  const capped = maintenance - deficit < b;
  const kt = p.kcalTarget && p.kcalTarget.rate === p.rateKgPerWeek ? p.kcalTarget : null;
  if (kt) return { bmr: Math.round(b), maintenance: Math.round(maintenance), calories: kt.kcal, protein: round5(p.proteinPerKg * trendKg), capped: false, adjusted: true };
  return {
    adjusted: false,
    bmr: Math.round(b),
    maintenance: Math.round(maintenance),
    calories: capped ? round10(b) : round10(maintenance - deficit),
    protein: round5(p.proteinPerKg * trendKg),
    capped,
  };
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

export interface Food {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  basis: 'per100g' | 'perServing';
  kcal: number;
  protein: number;
  carbs: number | null;
  fat: number | null;
  servingG?: number;
  servingLabel?: string;
  source: 'custom' | 'off' | 'recipe';
  /** Open Food Facts "prepared" values (cooked, made up), on the same basis as the as-sold ones. */
  prepared?: Nutrition;
  /** Set on the food a recipe logs through. */
  recipeId?: string;
  updatedAt: string;
}

export interface Amount { grams?: number; servings?: number }

export interface Nutrition { kcal: number; protein: number; carbs: number | null; fat: number | null }

/** Unrounded nutrition per gram or per serving (matching the entry's amount), so resizing stays exact. */
export interface PerUnit { kcal: number; protein: number; carbs: number | null; fat: number | null }

export interface DiaryEntry extends Nutrition {
  per?: PerUnit;
  id: string;
  date: string;
  meal: Meal;
  name: string;
  brand?: string;
  foodId?: string;
  amount: Amount;
  createdAt: string;
}

export type MealItem = Omit<DiaryEntry, 'id' | 'date' | 'meal' | 'createdAt'>;
export interface SavedMeal { id: string; name: string; items: MealItem[] }

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The food with its prepared values in place of the as-sold ones. */
export function asPrepared(food: Food): Food {
  const { prepared, ...rest } = food;
  if (!prepared) return rest;
  // The pack's serving is a dry/as-sold weight, so it doesn't apply to the prepared food.
  const { servingG: _g, servingLabel: _l, ...noServing } = rest;
  return { ...(food.basis === 'per100g' ? noServing : rest), ...prepared, name: `${food.name} (prepared)` };
}

/** How many grams (per100g) or servings (perServing) the amount is worth, as a multiplier. */
function factor(food: Food, amount: Amount): number {
  if (food.basis === 'per100g') {
    const g = amount.grams ?? (amount.servings !== undefined && food.servingG ? amount.servings * food.servingG : 0);
    return g / 100;
  }
  return amount.servings ?? (amount.grams !== undefined && food.servingG ? amount.grams / food.servingG : 0);
}

export function entryNutrition(food: Food, amount: Amount): Nutrition {
  const f = factor(food, amount);
  return {
    kcal: Math.round(food.kcal * f),
    protein: r1(food.protein * f),
    carbs: food.carbs === null ? null : r1(food.carbs * f),
    fat: food.fat === null ? null : r1(food.fat * f),
  };
}

function perUnit(food: Food, amount: Amount): PerUnit | undefined {
  const qty = amount.grams ?? amount.servings;
  if (!qty) return undefined;
  const f = factor(food, amount) / qty;
  return { kcal: food.kcal * f, protein: food.protein * f, carbs: food.carbs === null ? null : food.carbs * f, fat: food.fat === null ? null : food.fat * f };
}

export function makeEntry(food: Food, amount: Amount, date: string, meal: Meal, id: string, now: string): DiaryEntry {
  const per = perUnit(food, amount);
  return {
    id, date, meal, name: food.name, ...(food.brand ? { brand: food.brand } : {}), foodId: food.id,
    amount, ...entryNutrition(food, amount), ...(per ? { per } : {}), createdAt: now,
  };
}

export interface DayTotals { kcal: number; protein: number; byMeal: Record<Meal, { kcal: number; protein: number }> }

export function dayTotals(entries: Pick<DiaryEntry, 'meal' | 'kcal' | 'protein'>[]): DayTotals {
  const byMeal = Object.fromEntries(MEALS.map((m) => [m.id, { kcal: 0, protein: 0 }])) as DayTotals['byMeal'];
  let kcal = 0;
  let protein = 0;
  for (const e of entries) {
    byMeal[e.meal].kcal += e.kcal;
    byMeal[e.meal].protein = r1(byMeal[e.meal].protein + e.protein);
    kcal += e.kcal;
    protein = r1(protein + e.protein);
  }
  return { kcal, protein, byMeal };
}

/** Change an entry's amount by scaling its own snapshot (the food may have changed or gone since). */
export function rescaleEntry(e: DiaryEntry, amount: Amount): DiaryEntry {
  const byGrams = e.amount.grams !== undefined;
  const old = byGrams ? e.amount.grams : e.amount.servings;
  const next = byGrams ? amount.grams : amount.servings;
  if (next === undefined) return e;
  if (e.per) {
    const p = e.per;
    return {
      ...e, amount,
      kcal: Math.round(p.kcal * next), protein: r1(p.protein * next),
      carbs: p.carbs === null ? null : r1(p.carbs * next), fat: p.fat === null ? null : r1(p.fat * next),
    };
  }
  if (!old) return e;
  const f = next / old;
  return {
    ...e, amount,
    kcal: Math.round(e.kcal * f), protein: r1(e.protein * f),
    carbs: e.carbs === null ? null : r1(e.carbs * f), fat: e.fat === null ? null : r1(e.fat * f),
  };
}
