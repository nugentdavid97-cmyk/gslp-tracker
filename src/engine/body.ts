export interface WeighIn { date: string; kg: number }
export interface TrendPoint extends WeighIn { trendKg: number }

const ALPHA = 0.1;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Weigh-ins sorted by date, each with an exponentially smoothed trend (alpha 0.1). */
export function trendSeries(weights: WeighIn[]): TrendPoint[] {
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let t: number | null = null;
  return sorted.map((w) => {
    t = t === null ? w.kg : t + ALPHA * (w.kg - t);
    return { date: w.date, kg: w.kg, trendKg: r1(t) };
  });
}

export function latestTrendKg(weights: WeighIn[]): number | null {
  const s = trendSeries(weights);
  return s.length ? s[s.length - 1].trendKg : null;
}
