import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { startSession } from '../../data/repo';
import { buildCustomSession, lastLift, liftName, nextCustomWorkout, type CustomSession, type PlanConfig, type Session } from '../../engine';
import { fmtKg, newId } from '../format';

/** Home's workout card for your own plan: the suggested next workout, or any other you choose. */
export default function OwnPlanHero({ plan, sessions, inProgress }: { plan: PlanConfig; sessions: Session[]; inProgress: CustomSession | undefined }) {
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  if (inProgress) {
    return (
      <section className="card hero" aria-label="In progress">
        <h2 style={{ margin: 0 }}>In progress</h2>
        <h3 style={{ fontSize: 24 }}>{inProgress.workoutName}</h3>
        <button type="button" className="btn primary big" onClick={() => navigate('/workout')}>Resume workout</button>
      </section>
    );
  }
  const suggested = nextCustomWorkout(plan, sessions);
  if (!suggested) {
    return (
      <section className="card hero">
        <h3>No workouts yet</h3>
        <Link className="btn primary big" to="/settings">Add your workouts in Settings → Plan</Link>
      </section>
    );
  }
  const w = plan.workouts.find((x) => x.id === chosen) ?? suggested;
  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(false);
    try {
      await startSession(db, () => buildCustomSession(w, sessions, new Date().toISOString(), newId()));
      navigate('/workout');
    } catch {
      setError(true);
      setStarting(false);
    }
  };

  return (
    <section className="card hero" aria-label="Next workout">
      <div className="row between">
        <h2 style={{ margin: 0 }}>Next workout</h2>
        {w.id !== suggested.id && <span className="chip">Your choice</span>}
      </div>
      <h3 style={{ fontSize: 24 }}>{w.name}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {w.items.map((it, i) => {
          const last = lastLift(sessions, it.exerciseId);
          return (
            <li key={`${it.exerciseId}-${i}`} className="row between">
              <span>{liftName(it.exerciseId, plan)}</span>
              <span className="num muted">{last ? `last: ${fmtKg(last.kg)} kg × ${last.reps}` : 'new'}</span>
            </li>
          );
        })}
      </ul>
      {plan.workouts.length > 1 && (
        <label className="field">
          <span>Choose workout</span>
          <select value={w.id} onChange={(e) => setChosen(e.target.value)}>
            {plan.workouts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="btn primary big" onClick={start} disabled={starting}>Start workout</button>
      {error && <p className="error" role="alert">Couldn&apos;t start the workout on this phone. Try again.</p>}
    </section>
  );
}
