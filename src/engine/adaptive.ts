import { KCAL_PER_KG } from './nutrition';
import type { WeighIn } from './body';

/** A 'YYYY-MM-DD' day moved by n days (worked at noon UTC so clock changes can't shift it). */
export function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export const ADAPT_WINDOW = 21;
export const ADAPT_MIN_DAYS = 14;
export const ADAPT_MIN_WEIGHINS = 6;

export interface AdaptiveInput {
  /** Calories logged per day (any days; only the last 3 weeks before today are used). */
  days: { date: string; kcal: number }[];
  /** Raw weigh-ins (any days; only the last 3 weeks before today are used). */
  weighIns: WeighIn[];
  today: string;
  rateKgPerWeek: number;
  bmr: number;
  /** Today's target, used to spot days that weren't fully logged. */
  current: number;
}
export interface Adaptive { maintenance: number; calories: number; loggedDays: number }

/**
 * Real maintenance from what you ate and how fast your weight actually changed over the last 3 weeks,
 * and the target that gets your planned weekly rate from it. Null until there's enough data.
 * Weight change is the least-squares slope of the raw weigh-ins in the same window, so it doesn't
 * lag behind like the smoothed trend line does.
 */
export function adaptiveTarget({ days, weighIns, today, rateKgPerWeek, bmr, current }: AdaptiveInput): Adaptive | null {
  const from = shiftDay(today, -ADAPT_WINDOW);
  const logged = days.filter((d) => d.date >= from && d.date < today && d.kcal >= current / 2);
  if (logged.length < ADAPT_MIN_DAYS) return null;

  const pts = weighIns.filter((w) => w.date >= from && w.date < today).map((w) => ({ x: daysBetween(from, w.date), y: w.kg }));
  if (pts.length < ADAPT_MIN_WEIGHINS) return null;
  const xs = pts.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < ADAPT_MIN_DAYS || ADAPT_WINDOW - Math.max(...xs) > 4) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / pts.length;
  const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const kgPerDay = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);

  const avg = logged.reduce((s, d) => s + d.kcal, 0) / logged.length;
  const maintenance = Math.round(avg - kgPerDay * KCAL_PER_KG);
  const goal = maintenance - (rateKgPerWeek * KCAL_PER_KG) / 7;
  return { maintenance, calories: Math.round(Math.max(goal, bmr) / 10) * 10, loggedDays: logged.length };
}
