import { useState } from 'react';
import {
  EXERCISES, gslpId, loadableWeights, type ExerciseLog, type Settings,
} from '../../engine';
import { fmtKg } from '../format';
import PlateInfo from './PlateInfo';
import Sheet from './Sheet';
import Stepper from './Stepper';

interface Props {
  entry: ExerciseLog;
  settings: Settings;
  last: ExerciseLog | null;
  /** Receives an update function so the change applies to the latest stored copy. */
  onChange: (update: (entry: ExerciseLog) => ExerciseLog) => void;
  /** Called when a set goes from not logged to logged (starts the rest timer). */
  onSetLogged?: () => void;
}

export default function ExerciseCard({ entry, settings, last, onChange, onSetLogged }: Props) {
  const id = gslpId(entry.exerciseId);
  const def = EXERCISES[id];
  const eq = settings.equipment[settings.exercises[id].equipmentId];
  const [repSheet, setRepSheet] = useState<{ index: number; reps: number } | null>(null);
  const [weightSheet, setWeightSheet] = useState<number | null>(null);
  const allDone = entry.sets.every((s) => s.reps !== null);

  const setReps = (index: number, reps: number | null) => {
    const wasNull = entry.sets[index].reps === null;
    onChange((e) => ({ ...e, sets: e.sets.map((s, i) => (i === index ? { ...s, reps } : s)) }));
    if (wasNull && reps !== null) onSetLogged?.();
  };

  const tapSet = (index: number) => {
    const s = entry.sets[index];
    if (s.reps === null && !s.amrap) setReps(index, s.targetReps);
    else setRepSheet({ index, reps: s.reps ?? s.targetReps });
  };

  const weights = loadableWeights(eq);
  const lastText = last ? `${fmtKg(last.weightKg)} kg × ${last.sets.map((s) => s.reps ?? '–').join(', ')}` : null;

  return (
    <section className={`ex-card${allDone ? ' done' : ''}`}>
      <div className="row between">
        <h3>{def.name}</h3>
        <span className="muted small">
          {def.sets} × {def.kind === 'accessory' ? '10–12' : `${def.targetReps}${def.lastSetAmrap ? '+' : ''}`}
        </span>
      </div>
      <button type="button" className="weight-btn num" aria-label={`Edit ${def.name} weight`} onClick={() => setWeightSheet(entry.weightKg)}>
        {fmtKg(entry.weightKg)} kg{def.perDumbbell && <small>per dumbbell</small>}
      </button>
      {eq.kind === 'barbell' && <PlateInfo eq={eq} kg={entry.weightKg} />}
      <div className="sets">
        {entry.sets.map((s, i) => {
          const miss = s.reps !== null && s.reps < s.targetReps && def.kind === 'main';
          return (
            <button
              key={i}
              type="button"
              aria-label={`Set ${i + 1}${s.amrap ? ' (AMRAP)' : ''}`}
              aria-pressed={s.reps !== null}
              className={`set num${s.reps !== null ? (miss ? ' miss' : ' done') : ''}`}
              onClick={() => tapSet(i)}
            >
              {s.reps ?? s.targetReps}
              {s.amrap && <small>{s.reps === null ? 'MAX' : '+'}</small>}
            </button>
          );
        })}
      </div>
      {lastText && <p className="muted small">Last time: <span className="num">{lastText}</span></p>}

      {repSheet && (
        <Sheet title={`${def.name} — set ${repSheet.index + 1}`} onClose={() => setRepSheet(null)}>
          <Stepper label="reps" value={repSheet.reps} step={1} min={0} max={50} onChange={(reps) => setRepSheet({ ...repSheet, reps })} />
          <div className="grid2">
            <button type="button" className="btn" onClick={() => { setReps(repSheet.index, null); setRepSheet(null); }}>Clear</button>
            <button type="button" className="btn primary" onClick={() => { setReps(repSheet.index, repSheet.reps); setRepSheet(null); }}>Save</button>
          </div>
        </Sheet>
      )}

      {weightSheet !== null && (
        <Sheet title={`${def.name} weight`} onClose={() => setWeightSheet(null)}>
          <Stepper label="weight" value={weightSheet} step={1} values={weights}
            onChange={setWeightSheet} format={(v) => `${fmtKg(v)} kg`} />
          {eq.kind === 'barbell' && <PlateInfo eq={eq} kg={weightSheet} />}
          <div className="grid2">
            <button type="button" className="btn" onClick={() => setWeightSheet(null)}>Cancel</button>
            <button type="button" className="btn primary" onClick={() => { const kg = weightSheet; onChange((e) => ({ ...e, weightKg: kg })); setWeightSheet(null); }}>Save</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
