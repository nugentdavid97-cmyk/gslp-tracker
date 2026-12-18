import { Link } from 'react-router-dom';
import { EXERCISES, gslpId, isGslp, liftName, slotInfo, type ExerciseLog } from '../../engine';
import { fmtDate, fmtKg } from '../format';
import { useAppData } from '../useAppData';

const repsText = (e: ExerciseLog) => e.sets.map((x) => x.reps ?? '–').join(', ');
/** Heaviest weight actually lifted (logged sets), not one selected and never used. */
const topKg = (e: ExerciseLog) => {
  const lifted = e.sets.filter((x) => x.reps !== null).map((x) => x.weightKg ?? e.weightKg);
  return lifted.length ? Math.max(...lifted) : e.weightKg;
};

export default function History() {
  const { ready, sessions, derived, plan } = useAppData();
  const finished = sessions.filter((s) => s.status === 'finished').reverse();
  return (
    <main className="page">
      <h1>History</h1>
      {ready && finished.length === 0 && <p className="muted">No workouts yet. Finished workouts show up here.</p>}
      {finished.map((s) => {
        if (!isGslp(s)) {
          return (
            <Link key={s.id} to={`/history/${s.id}`} className="card hist-item">
              <div className="row between">
                <h3>{fmtDate(s.startedAt)}</h3>
                <span className="chip">{s.workoutName}</span>
              </div>
              {s.entries.filter((e) => e.sets.some((x) => x.reps !== null)).map((e, i) => (
                <div key={`${e.exerciseId}-${i}`} className="row between small">
                  <span>{liftName(e.exerciseId, plan)}</span>
                  <span className="num muted">{fmtKg(topKg(e))} × {repsText(e)}</span>
                </div>
              ))}
            </Link>
          );
        }
        const info = slotInfo(s.slot);
        const changes = (derived?.decisions ?? []).filter((d) => d.sessionId === s.id && (d.change === 'increase' || d.change === 'deload'));
        return (
          <Link key={s.id} to={`/history/${s.id}`} className="card hist-item">
            <div className="row between">
              <h3>{fmtDate(s.startedAt)}</h3>
              <span className="chip">{info.templateId} · W{info.week}</span>
            </div>
            {s.entries.filter((e) => EXERCISES[gslpId(e.exerciseId)].kind === 'main').map((e) => (
              <div key={e.exerciseId} className="row between small">
                <span>{EXERCISES[gslpId(e.exerciseId)].name}</span>
                <span className="num muted">{fmtKg(e.weightKg)} × {repsText(e)}</span>
              </div>
            ))}
            {changes.length > 0 && (
              <div className="row wrap">
                {changes.map((d) => (
                  <span key={d.exerciseId} className={`chip ${d.change === 'increase' ? 'up' : 'down'}`}>
                    {d.change === 'increase' ? '↑' : '↓'} {EXERCISES[d.exerciseId].name} {fmtKg(d.afterKg)}
                  </span>
                ))}
              </div>
            )}
          </Link>
        );
      })}
    </main>
  );
}
