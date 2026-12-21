import { KCAL_PER_KG } from './nutrition';
import type { TrendPoint } from './body';

/** A 'YYYY-MM-DD' day moved by n days (worked at noon UTC so clock changes can't shift it). */
export function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export const ADAPT_WINDOW = 21;
export const ADAPT_MIN_DAYS = 14;

export interface AdaptiveInput {
  /** Calories logged per day (any days; only the last 3 weeks before today are used). */
  days: { date: string; kcal: number }[];
  trend: TrendPoint[];
  today: string;
  rateKgPerWeek: number;
  bmr: number;
  /** Today's target, used to spot days that weren't fully logged. */
  current: number;
}
export interface Adaptive { maintenance: number; calories: number; loggedDays: number }

/**
 * Real maintenance from what you ate and what your weight trend did over the last 3 weeks,
 * and the target that gets your planned weekly rate from it. Null until there's enough data.
 */
export function adaptiveTarget({ days, trend, today, rateKgPerWeek, bmr, current }: AdaptiveInput): Adaptive | null {
  const from = shiftDay(today, -ADAPT_WINDOW);
  const logged = days.filter((d) => d.date >= from && d.date < today && d.kcal >= current / 2);
  if (logged.length < ADAPT_MIN_DAYS) return null;

  const points = trend.filter((t) => t.date < today);
  const end = points[points.length - 1];
  if (!end || daysBetween(end.date, today) > 4) return null;
  const start = [...points].reverse().find((t) => t.date <= from) ?? points.find((t) => t.date >= from);
  if (!start) return null;
  const span = daysBetween(start.date, end.date);
  if (span < ADAPT_MIN_DAYS) return null;

  const avg = logged.reduce((s, d) => s + d.kcal, 0) / logged.length;
  const maintenance = Math.round(avg - ((end.trendKg - start.trendKg) * KCAL_PER_KG) / span);
  const goal = maintenance - (rateKgPerWeek * KCAL_PER_KG) / 7;
  return { maintenance, calories: Math.round(Math.max(goal, bmr) / 10) * 10, loggedDays: logged.length };
}
