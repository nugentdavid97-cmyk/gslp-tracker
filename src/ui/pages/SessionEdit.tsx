import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '../../data/db';
import { deleteSession, putSession } from '../../data/repo';
import { gslpId, isGslp, lastLift, lastPerformance, slotInfo, type Session, workoutDate } from '../../engine';
import CustomExerciseCard from '../components/CustomExerciseCard';
import ExerciseCard from '../components/ExerciseCard';
import { fmtDate } from '../format';
import { useAppData } from '../useAppData';

export default function SessionEdit() {
  const { id } = useParams();
  const { ready, settings, sessions, plan } = useAppData();
  const navigate = useNavigate();
  const original = sessions.find((s) => s.id === id);
  const [draft, setDraft] = useState<Session | null>(null);
  useEffect(() => { if (original && !draft) setDraft(original); }, [original, draft]);

  if (!ready) return <main className="page" />;
  if (!original || !settings) {
    return (
      <main className="page">
        <h1>Workout not found</h1>
        <Link className="btn" to="/history">Back to history</Link>
      </main>
    );
  }
  if (!draft) return <main className="page" />;

  const dirty = JSON.stringify(draft) !== JSON.stringify(original);
  const save = async () => { await putSession(db, draft); navigate('/history'); };
  const remove = async () => {
    if (!confirm('Delete this workout? Weights after it will be recalculated.')) return;
    await deleteSession(db, draft.id);
    navigate('/history');
  };

  return (
    <main className="page">
      <Link to="/history" className="btn ghost" style={{ alignSelf: 'flex-start' }}>‹ History</Link>
      <div>
        <h1>Edit workout</h1>
        <p className="muted">
          {fmtDate(workoutDate(draft))} · {isGslp(draft) ? `${draft.templateId} · Week ${slotInfo(draft.slot).week}` : draft.workoutName}
        </p>
      </div>
      {isGslp(draft) && <p className="muted small">Changes here recalculate every weight that came after this workout.</p>}
      {draft.entries.map((entry, i) => {
        const before = sessions.filter((s) => s.startedAt < draft.startedAt);
        const onChange = (fn: (e: typeof entry) => typeof entry) =>
          setDraft((d) => (d ? ({ ...d, entries: d.entries.map((x, j) => (j === i ? fn(x) : x)) } as Session) : d));
        return isGslp(draft) ? (
          <ExerciseCard key={entry.exerciseId} entry={entry} settings={settings}
            last={lastPerformance(before, gslpId(entry.exerciseId))} onChange={onChange} />
        ) : (
          <CustomExerciseCard key={`${entry.exerciseId}-${i}`} entry={entry} plan={plan} settings={settings}
            last={lastLift(before, entry.exerciseId)} onChange={onChange} applyToLogged />
        );
      })}
      <button type="button" className="btn primary big" disabled={!dirty} onClick={save}>Save changes</button>
      <button type="button" className="btn danger" onClick={remove}>Delete workout</button>
    </main>
  );
}
