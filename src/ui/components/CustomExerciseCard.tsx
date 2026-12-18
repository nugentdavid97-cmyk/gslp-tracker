import { useState } from 'react';
import { liftEquipment, liftName, liftStep, type ExerciseLog, type PlanConfig, type Settings } from '../../engine';
import { fmtKg } from '../format';
import PlateInfo from './PlateInfo';
import Sheet from './Sheet';
import Stepper from './Stepper';
import { parseNum } from './TextField';

interface Props {
  entry: ExerciseLog;
  plan: Pick<PlanConfig, 'exercises'>;
  settings: Settings;
  last: { kg: number; reps: number } | null;
  onChange: (update: (entry: ExerciseLog) => ExerciseLog) => void;
  onSetLogged?: () => void;
  /** Editing a past workout: a weight change also corrects the sets already logged. */
  applyToLogged?: boolean;
}

/** An own-plan exercise: you choose the weight (starting from last time) and it is stored with each set. */
export default function CustomExerciseCard({ entry, plan, settings, last, onChange, onSetLogged, applyToLogged = false }: Props) {
  const name = liftName(entry.exerciseId, plan);
  const eq = liftEquipment(entry.exerciseId, plan);
  const shown = (kg: number) => (kg > 0 || eq === 'bodyweight' ? String(kg) : '');
  const [text, setText] = useState(shown(entry.weightKg));
  const [seen, setSeen] = useState(entry.weightKg);
  if (entry.weightKg !== seen) {
    setSeen(entry.weightKg);
    if ((parseNum(text) ?? 0) !== entry.weightKg) setText(shown(entry.weightKg));
  }
  const [hint, setHint] = useState(false);
  const [repSheet, setRepSheet] = useState<{ index: number; reps: number } | null>(null);
  // Judge from the box (updated as you type) rather than the stored copy, which arrives a moment later.
  const needsWeight = eq !== 'bodyweight' && !((parseNum(text) ?? 0) > 0);
  const allDone = entry.sets.every((s) => s.reps !== null);
  const bar = settings.equipment.barbell;

  const setWeight = (kg: number) => {
    setHint(false);
    onChange((e) => ({
      ...e, weightKg: kg,
      ...(applyToLogged ? { sets: e.sets.map((x) => (x.reps !== null ? { ...x, weightKg: kg } : x)) } : {}),
    }));
  };
  const stepFrom = (cur: number, dir: 1 | -1) =>
    (eq === 'barbell' && bar.kind === 'barbell' && dir === 1 && cur < bar.barKg ? bar.barKg : liftStep(eq, settings, cur, dir));
  const step = (dir: 1 | -1) => {
    setHint(false);
    // Show the result at once (so a quick tap on a set sees it), but work it out from the latest stored
    // weight so fast repeated taps each count.
    setText(shown(stepFrom(parseNum(text) ?? entry.weightKg, dir)));
    onChange((e) => {
      const kg = stepFrom(e.weightKg, dir);
      return { ...e, weightKg: kg, ...(applyToLogged ? { sets: e.sets.map((x) => (x.reps !== null ? { ...x, weightKg: kg } : x)) } : {}) };
    });
  };
  const tapSet = (index: number) => {
    const s = entry.sets[index];
    if (s.reps !== null) return setRepSheet({ index, reps: s.reps });
    if (needsWeight) return setHint(true);
    // Use the latest stored weight, not this render's copy, so a quick +/− then tap logs the new weight.
    onChange((e) => (eq !== 'bodyweight' && !(e.weightKg > 0) ? e
      : { ...e, sets: e.sets.map((x, i) => (i === index ? { ...x, reps: x.targetReps, weightKg: e.weightKg } : x)) }));
    onSetLogged?.();
  };
  const saveReps = (index: number, reps: number | null) => onChange((e) => ({
    ...e, sets: e.sets.map((x, i) => (i === index ? (reps === null ? { targetReps: x.targetReps, reps: null, amrap: false } : { ...x, reps }) : x)),
  }));

  return (
    <section className={`ex-card${allDone ? ' done' : ''}`} aria-label={name}>
      <div className="row between">
        <h3>{name}</h3>
        <span className="muted small">{entry.sets.length} × {entry.sets[0]?.targetReps ?? '–'}</span>
      </div>
      <div className="row weight-row">
        <button type="button" className="icon-btn big-step" aria-label={`Decrease ${name} weight`} onClick={() => step(-1)}>−</button>
        <input className="weight-input num" type="number" inputMode="decimal" step="any" min="0" aria-label={`${name} weight (kg)`}
          placeholder="kg" value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = parseNum(e.target.value);
            setWeight(n === null ? 0 : Math.round(n * 100) / 100);
          }} />
        <span className="muted">kg{eq === 'dumbbells' ? ' each' : ''}</span>
        <button type="button" className="icon-btn big-step" aria-label={`Increase ${name} weight`} onClick={() => step(1)}>+</button>
      </div>
      {eq === 'bodyweight' && <p className="muted small">Added weight — 0 means bodyweight only.</p>}
      {eq === 'barbell' && bar.kind === 'barbell' && entry.weightKg >= bar.barKg && <PlateInfo eq={bar} kg={entry.weightKg} />}
      {hint && <p className="error small" role="alert">Enter a weight first.</p>}
      {applyToLogged && <p className="muted small">Changing the weight here updates every logged set.</p>}
      <div className="sets">
        {entry.sets.map((s, i) => (
          <button key={i} type="button" aria-label={`Set ${i + 1}`} aria-pressed={s.reps !== null}
            className={`set num${s.reps !== null ? (s.reps < s.targetReps ? ' miss' : ' done') : ''}`} onClick={() => tapSet(i)}>
            {s.reps ?? s.targetReps}
            {s.reps !== null && s.weightKg !== undefined && s.weightKg !== entry.weightKg && <small>{fmtKg(s.weightKg)}</small>}
          </button>
        ))}
        <button type="button" className="set add-set" aria-label="Add set"
          onClick={() => onChange((e) => ({ ...e, sets: [...e.sets, { targetReps: e.sets.at(-1)?.targetReps ?? 8, reps: null, amrap: false }] }))}>+</button>
      </div>
      {last && <p className="muted small">Last time: <span className="num">{fmtKg(last.kg)} kg × {last.reps}</span></p>}

      {repSheet && (
        <Sheet title={`${name} — set ${repSheet.index + 1}`} onClose={() => setRepSheet(null)}>
          <Stepper label="reps" value={repSheet.reps} step={1} min={0} max={50} onChange={(reps) => setRepSheet({ ...repSheet, reps })} />
          <div className="grid2">
            <button type="button" className="btn" onClick={() => { saveReps(repSheet.index, null); setRepSheet(null); }}>Clear</button>
            <button type="button" className="btn primary" onClick={() => { saveReps(repSheet.index, repSheet.reps); setRepSheet(null); }}>Save</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
