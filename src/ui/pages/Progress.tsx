import { useState } from 'react';
import { e1rmHistory, EXERCISE_IDS, EXERCISES, records, weightHistory, type ExerciseId } from '../../engine';
import LineChart from '../components/LineChart';
import { fmtDate, fmtKg } from '../format';
import { useAppData } from '../useAppData';

const ORDER: ExerciseId[] = [
  ...EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'main'),
  ...EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'accessory'),
];
const ms = (iso: string) => new Date(iso).getTime();

export default function Progress() {
  const { ready, sessions, derived } = useAppData();
  const [id, setId] = useState<ExerciseId>('bench');
  if (!ready) return <main className="page"><h1>Progress</h1></main>;
  const def = EXERCISES[id];
  const main = def.kind === 'main';
  const each = def.perDumbbell ? ' each' : '';

  const weights = weightHistory(sessions, derived?.decisions ?? [], id);
  const e1rm = main ? e1rmHistory(sessions, id) : [];
  const pr = records(sessions, id);

  return (
    <main className="page">
      <h1>Progress</h1>

      <div className="chip-scroll" role="group" aria-label="Lift">
        {ORDER.map((x) => (
          <button key={x} type="button" className="chip-btn" aria-pressed={x === id} onClick={() => setId(x)}>
            {EXERCISES[x].name}
          </button>
        ))}
      </div>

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
