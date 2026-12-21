import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { deleteSession, finishSession, updateEntry } from '../../data/repo';
import { gslpId, isGslp, lastLift, lastPerformance, restFor, slotInfo, type ExerciseLog } from '../../engine';
import { primeAudio } from '../beep';
import CustomExerciseCard from '../components/CustomExerciseCard';
import ExerciseCard from '../components/ExerciseCard';
import RestTimer from '../components/RestTimer';
import { loadTimer, startTimer, storeTimer, type Timer } from '../timer';
import { useAppData } from '../useAppData';
import { useWakeLock } from '../useWakeLock';

const DAY_NAMES = { Mon: 'Monday', Wed: 'Wednesday', Fri: 'Friday' } as const;

export default function Workout() {
  const { ready, settings, sessions, inProgress: session, plan } = useAppData();
  const navigate = useNavigate();
  const [timer, setTimerState] = useState<Timer | null>(loadTimer);
  useWakeLock(Boolean(session));

  const setTimer = (t: Timer | null) => { storeTimer(t); setTimerState(t); };

  if (!ready) return <main className="page workout" />;
  if (!session || !settings) {
    return (
      <main className="page">
        <h1>No workout in progress</h1>
        <Link className="btn primary big" to="/">Back to home</Link>
      </main>
    );
  }

  const update = (i: number, fn: (e: ExerciseLog) => ExerciseLog) => updateEntry(db, session.id, i, fn);

  const finish = async () => {
    const missing = session.entries.some((e) => e.sets.some((s) => s.reps === null));
    if (missing && !confirm("Some sets aren't logged. Finish anyway? Unlogged lifts keep their weight.")) return;
    await finishSession(db, session.id, new Date().toISOString());
    setTimer(null);
    navigate('/', { state: { finished: true } });
  };

  const discard = async () => {
    if (!confirm('Discard this workout? Nothing from it will be saved.')) return;
    await deleteSession(db, session.id);
    setTimer(null);
    navigate('/');
  };

  return (
    <main className="page workout">
      <div className="row between">
        <Link to="/" className="btn ghost" aria-label="Back to home">‹ Home</Link>
        <button type="button" className="btn primary" onClick={finish}>Finish</button>
      </div>
      {isGslp(session) ? (
        <div>
          <h1>Week {slotInfo(session.slot).week} · {DAY_NAMES[slotInfo(session.slot).day]}</h1>
          <p className="muted">Workout {session.templateId}</p>
        </div>
      ) : (
        <div>
          <h1>{session.workoutName}</h1>
          <p className="muted">Your plan · weights start from last time</p>
        </div>
      )}
      {!isGslp(session) && session.entries.map((entry, i) => (
        <CustomExerciseCard
          key={`${entry.exerciseId}-${i}`}
          entry={entry}
          plan={plan}
          settings={settings}
          last={lastLift(sessions.filter((x) => x.id !== session.id), entry.exerciseId)}
          onChange={(e) => update(i, e)}
          onSetLogged={() => { primeAudio(); setTimer(startTimer(Date.now(), restFor(plan, session.workoutId, entry.exerciseId, i))); }}
        />
      ))}
      {isGslp(session) && session.entries.map((entry, i) => (
        <ExerciseCard
          key={entry.exerciseId}
          entry={entry}
          settings={settings}
          last={lastPerformance(sessions, gslpId(entry.exerciseId), session.id)}
          onChange={(e) => update(i, e)}
          onSetLogged={() => { primeAudio(); setTimer(startTimer(Date.now(), settings.exercises[gslpId(entry.exerciseId)].restSec)); }}
        />
      ))}
      <button type="button" className="btn danger" onClick={discard}>Discard workout</button>
      {timer && <RestTimer timer={timer} onChange={setTimer} />}
    </main>
  );
}
