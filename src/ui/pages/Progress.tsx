import { useState } from 'react';
import {
  e1rmHistory, EXERCISE_IDS, EXERCISES, fmtBodyweight, isGslpLift, KG_PER_LB, kgToStLb, liftEquipment, liftName, records, weightHistory,
  type BodyweightUnit, type ExerciseId, type LiftId, type PlanConfig, type Session, type TrendPoint,
} from '../../engine';
import LineChart from '../components/LineChart';
import { fmtDate, fmtDay, fmtKg, shiftDate } from '../format';
import { useAppData } from '../useAppData';

const ORDER: ExerciseId[] = [
  ...EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'main'),
  ...EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'accessory'),
];
const ms = (iso: string) => new Date(iso).getTime();

/** GSLP: the programme's lifts, then anything else logged. Own plan: lifts logged, plan order first. */
function liftOrder(plan: PlanConfig, sessions: Session[]): LiftId[] {
  const logged = new Set(sessions.filter((s) => s.status === 'finished')
    .flatMap((s) => s.entries.filter((e) => e.sets.some((x) => (x.reps ?? 0) >= 1)).map((e) => e.exerciseId)));
  const planned = plan.mode === 'gslp' ? ORDER : plan.workouts.flatMap((w) => w.items.map((i) => i.exerciseId)).filter((id) => logged.has(id));
  return [...new Set([...planned, ...logged])];
}

export default function Progress() {
  const { ready, sessions, derived, weights: bodyweights, profile, plan } = useAppData();
  const [picked, setId] = useState<LiftId | 'bodyweight' | null>(null);
  if (!ready) return <main className="page"><h1>Progress</h1></main>;
  const lifts = liftOrder(plan, sessions);
  const id = picked ?? lifts[0] ?? 'bodyweight';
  const chips = (
    <div className="chip-scroll" role="group" aria-label="Lift">
      <button type="button" className="chip-btn" aria-pressed={id === 'bodyweight'} onClick={() => setId('bodyweight')}>Bodyweight</button>
      {lifts.map((x) => (
        <button key={x} type="button" className="chip-btn" aria-pressed={x === id} onClick={() => setId(x)}>
          {liftName(x, plan)}
        </button>
      ))}
    </div>
  );
  if (id === 'bodyweight') {
    return <main className="page"><h1>Progress</h1>{chips}<Bodyweight weights={bodyweights} unit={profile.bodyweightUnit ?? 'kg'} /></main>;
  }
  const def = isGslpLift(id) ? EXERCISES[id] : null;
  const each = (def ? def.perDumbbell : liftEquipment(id, plan) === 'dumbbells') ? ' each' : '';

  const weights = weightHistory(sessions, derived?.decisions ?? [], id);
  const all1rm = e1rmHistory(sessions, id);
  // e1RM for GSLP main lifts and any own-plan lift lifted with weight on.
  const main = def ? def.kind === 'main' : all1rm.some((p) => p.kg > 0);
  const e1rm = main ? all1rm : [];
  const pr = records(sessions, id);

  return (
    <main className="page">
      <h1>Progress</h1>

      {chips}

      <div className="grid2">
        <div className="stat" role="group" aria-label="Heaviest">
          <div className="label">Heaviest</div>
          <div className="value num">{pr.heaviest ? `${fmtKg(pr.heaviest.kg)} kg${each}` : '—'}</div>
          {pr.heaviest && <div className="muted small">{fmtDate(pr.heaviest.at)}</div>}
        </div>
        {main && (
          <div className="stat" role="group" aria-label="Best estimated 1RM">
            <div className="label">Best estimated 1RM</div>
            <div className="value num">{pr.bestE1rm ? `${fmtKg(pr.bestE1rm.kg)} kg` : '—'}</div>
            {pr.bestE1rm && (
              <div className="muted small num">{fmtKg(pr.bestE1rm.setKg)} × {pr.bestE1rm.reps} · {fmtDate(pr.bestE1rm.at)}</div>
            )}
          </div>
        )}
      </div>

      <section className="card">
        <h3>Working weight</h3>
        <LineChart label="Working weight" unit="kg"
          points={weights.map((p) => ({ x: ms(p.at), y: p.kg, marker: p.deload }))} />
      </section>

      {main && (
        <section className="card">
          <h3>Estimated 1RM</h3>
          <p className="muted small">From your best set each workout (Epley formula).</p>
          <LineChart label="Estimated 1RM" unit="kg" points={e1rm.map((p) => ({ x: ms(p.at), y: p.kg }))} />
        </section>
      )}

      {main && pr.repsByWeight.length > 0 && (
        <section className="card">
          <h3>Most reps at each weight</h3>
          <table className="pr-table" aria-label="Most reps at each weight">
            <thead><tr><th scope="col">Weight</th><th scope="col">Best set</th><th scope="col">Date</th></tr></thead>
            <tbody>
              {pr.repsByWeight.slice(0, 8).map((r) => (
                <tr key={r.kg}>
                  <td className="num">{fmtKg(r.kg)} kg</td>
                  <td className="num">{r.reps} reps</td>
                  <td className="muted">{fmtDate(r.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

/** A change in bodyweight: kg, or pounds when bodyweight is shown in stone. */
const signed = (kg: number, unit: BodyweightUnit) => {
  const n = Math.round((unit === 'st' ? kg / KG_PER_LB : kg) * 10) / 10;
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtKg(Math.abs(n))} ${unit === 'st' ? 'lb' : 'kg'}`;
};
const stTick = (kg: number) => { const { st, lb } = kgToStLb(kg); return `${st} st ${Math.round(lb)}`; };

function Bodyweight({ weights, unit }: { weights: TrendPoint[]; unit: BodyweightUnit }) {
  const last = weights.at(-1);
  const weekAgo = last ? [...weights].reverse().find((w) => w.date <= shiftDate(last.date, -7)) : undefined;
  const ms = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
  return (
    <>
      <div className="grid3 stats3">
        <div className="stat" role="group" aria-label="Latest trend">
          <div className="label">Trend</div>
          <div className="value num">{last ? fmtBodyweight(last.trendKg, unit) : '—'}</div>
          {last && <div className="muted small">{fmtDay(last.date)}</div>}
        </div>
        <div className="stat" role="group" aria-label="Last 7 days">
          <div className="label">7 days</div>
          <div className="value num">{last && weekAgo ? signed(last.trendKg - weekAgo.trendKg, unit) : '—'}</div>
        </div>
        <div className="stat" role="group" aria-label="Since first weigh-in">
          <div className="label">Since start</div>
          <div className="value num">{last ? signed(last.trendKg - weights[0].trendKg, unit) : '—'}</div>
        </div>
      </div>
      <section className="card">
        <h3>Bodyweight</h3>
        <p className="muted small">The trend smooths out day-to-day water and food swings. Your calorie target uses it.</p>
        <LineChart label="Bodyweight" unit="kg" emptyText="Weigh in on a couple of days to see your trend"
          points={weights.map((w) => ({ x: ms(w.date), y: w.kg }))} trend={weights.map((w) => w.trendKg)}
          {...(unit === 'st' ? { format: (v: number) => fmtBodyweight(v, 'st'), tickFormat: stTick } : {})} />
      </section>
    </>
  );
}
