import type { Food, MealItem, Nutrition } from './nutrition';

/** A home-cooked dish: ingredients as weighed raw, and the weight of the whole cooked dish. */
export interface Recipe {
  id: string;
  name: string;
  /** Each ingredient keeps its own copy of its nutrition (editing a food later doesn't change the recipe). */
  items: MealItem[];
  cookedG: number;
  /** The food in My foods that logs this recipe. */
  foodId: string;
  updatedAt: string;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The whole dish. If any ingredient's carbs (or fat) are unknown, so are the recipe's. */
export function recipeTotals(items: MealItem[]): Nutrition {
  const sum = (k: 'carbs' | 'fat') => (items.some((i) => i[k] === null) ? null : r1(items.reduce((s, i) => s + (i[k] ?? 0), 0)));
  return {
    kcal: Math.round(items.reduce((s, i) => s + i.kcal, 0)),
    protein: r1(items.reduce((s, i) => s + i.protein, 0)),
    carbs: sum('carbs'),
    fat: sum('fat'),
  };
}

/** The per-100 g food (of the cooked dish) that logs this recipe. */
export function recipeFood(r: Recipe, now: string): Food {
  const t = recipeTotals(r.items);
  const per = (n: number) => (n * 100) / r.cookedG;
  return {
    id: r.foodId, name: r.name, basis: 'per100g',
    kcal: Math.round(per(t.kcal)), protein: r1(per(t.protein)),
    carbs: t.carbs === null ? null : r1(per(t.carbs)), fat: t.fat === null ? null : r1(per(t.fat)),
    source: 'recipe', recipeId: r.id, updatedAt: now,
  };
}
