import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../data/db';
import { saveProfile } from '../../data/repo';
import { ADAPT_WINDOW, adaptiveTarget, type Profile, type Targets, type TrendPoint } from '../../engine';
import { fmtInt, shiftDate } from '../format';

/** Home's suggestion: a calorie target worked out from what you've actually eaten and weighed. */
export default function AdaptiveCard({ profile, targets, weights, today }: {
  profile: Profile; targets: Targets | null; weights: TrendPoint[]; today: string;
}) {
  const from = shiftDate(today, -ADAPT_WINDOW);
  const days = useLiveQuery(async () => {
    const byDay = new Map<string, number>();
    for (const e of await db.diary.where('date').between(from, today).toArray()) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.kcal);
    return [...byDay].map(([date, kcal]) => ({ date, kcal }));
  }, [from, today]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!targets || !days) return null;
  if (profile.adaptSeenOn && shiftDate(profile.adaptSeenOn, 7) > today) return null;
  const s = adaptiveTarget({ days, weighIns: weights, today, rateKgPerWeek: profile.rateKgPerWeek, bmr: targets.bmr, current: targets.calories });
  if (!s || Math.abs(s.calories - targets.calories) < 100) return null;

  const save = async (p: Profile) => {
    setBusy(true);
    setError(null);
    try { await saveProfile(db, p); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const goal = profile.rateKgPerWeek === 0 ? 'To keep your weight steady' : `To lose ${profile.rateKgPerWeek} kg a week`;
  return (
    <section className="card adaptive" aria-labelledby="adaptive-h">
      <h2 id="adaptive-h" className="small-h">Suggested calorie target</h2>
      <p>
        Your food logs ({s.loggedDays} days in the last 3 weeks) and weigh-ins say you burn about <strong className="num">{fmtInt(s.maintenance)} kcal a day</strong>.
        {' '}{goal}, aim for <strong className="num">{fmtInt(s.calories)}</strong> (now {fmtInt(targets.calories)}).
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={() => void save({ ...profile, adaptSeenOn: today })}>Not now</button>
        <button type="button" className="btn primary" disabled={busy}
          onClick={() => void save({ ...profile, kcalTarget: { kcal: s.calories, on: today, rate: profile.rateKgPerWeek }, adaptSeenOn: today })}>
          Use {fmtInt(s.calories)} kcal
        </button>
      </div>
    </section>
  );
}
