import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { deleteSession, putSession } from '../../data/repo';
import { lastPerformance, slotInfo, type ExerciseLog } from '../../engine';
import { primeAudio } from '../beep';
import ExerciseCard from '../components/ExerciseCard';
import RestTimer from '../components/RestTimer';
import { loadTimer, startTimer, storeTimer, type Timer } from '../timer';
import { useAppData } from '../useAppData';
import { useWakeLock } from '../useWakeLock';

const DAY_NAMES = { Mon: 'Monday', Wed: 'Wednesday', Fri: 'Friday' } as const;

export default function Workout() {
  const { ready, settings, sessions, inProgress: session } = useAppData();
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

  const info = slotInfo(session.slot);
  const update = (i: number, entry: ExerciseLog) =>
    putSession(db, { ...session, entries: session.entries.map((e, j) => (j === i ? entry : e)) });

  const finish = async () => {
    const missing = session.entries.some((e) => e.sets.some((s) => s.reps === null));
    if (missing && !confirm("Some sets aren't logged. Finish anyway? Unlogged lifts keep their weight.")) return;
    await putSession(db, { ...session, status: 'finished', finishedAt: new Date().toISOString() });
    setTimer(null);
    navigate('/');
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
      <div>
        <h1>Week {info.week} · {DAY_NAMES[info.day]}</h1>
        <p className="muted">Workout {info.templateId}</p>
      </div>
      {session.entries.map((entry, i) => (
        <ExerciseCard
          key={entry.exerciseId}
          entry={entry}
          settings={settings}
          last={lastPerformance(sessions, entry.exerciseId, session.id)}
          onChange={(e) => update(i, e)}
          onSetLogged={() => { primeAudio(); setTimer(startTimer(Date.now(), settings.exercises[entry.exerciseId].restSec)); }}
        />
      ))}
      <button type="button" className="btn danger" onClick={discard}>Discard workout</button>
      {timer && <RestTimer timer={timer} onChange={setTimer} />}
    </main>
  );
}
