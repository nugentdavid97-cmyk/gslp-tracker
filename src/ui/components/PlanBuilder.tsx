import { useState } from 'react';
import { LIBRARY, liftEquipment, liftName, type CustomWorkout, type LiftEquipment, type PlanConfig, type PlanItem } from '../../engine';
import { newId } from '../format';
import NumField from './NumField';
import Sheet from './Sheet';
import TextField from './TextField';

type Draft = Pick<PlanConfig, 'workouts' | 'exercises'>;
const EQUIPMENT: { id: LiftEquipment; name: string }[] = [
  { id: 'barbell', name: 'Barbell' }, { id: 'dumbbells', name: 'Dumbbells' },
  { id: 'machine', name: 'Machine / cable' }, { id: 'bodyweight', name: 'Bodyweight' },
];

const move = <T,>(list: T[], i: number, by: number): T[] => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

/** Edit own-plan workouts: names, order, exercises with sets × reps and rest. */
export default function PlanBuilder({ value, onChange }: { value: Draft; onChange: (d: Draft) => void }) {
  const [picking, setPicking] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const setWorkouts = (workouts: CustomWorkout[]) => onChange({ ...value, workouts });
  const setWorkout = (i: number, w: CustomWorkout) => setWorkouts(value.workouts.map((x, j) => (j === i ? w : x)));
  const setItem = (i: number, k: number, patch: Partial<PlanItem>) => {
    const w = value.workouts[i];
    setWorkout(i, { ...w, items: w.items.map((it, j) => (j === k ? { ...it, ...patch } : it)) });
  };
  const addItem = (i: number, exerciseId: string, equipment: LiftEquipment, exercises = value.exercises) => {
    const w = value.workouts[i];
    const item: PlanItem = { exerciseId, sets: 3, reps: 8, restSec: equipment === 'barbell' ? 120 : 90 };
    onChange({ exercises, workouts: value.workouts.map((x, j) => (j === i ? { ...w, items: [...w.items, item] } : x)) });
    setPicking(null);
  };

  return (
    <div className="stack">
      {value.workouts.map((w, i) => {
        const label = w.name.trim() || `Workout ${i + 1}`;
        return (
          <section key={w.id} className="card" aria-label={label} style={{ background: 'var(--surface-2)' }}>
            <TextField label={`Workout ${i + 1} name`} value={w.name} placeholder="e.g. Push" onChange={(name) => setWorkout(i, { ...w, name })} />
            {w.items.map((it, k) => (
              <div key={`${it.exerciseId}-${k}`} className="plan-item">
                <div className="row between">
                  <strong>{liftName(it.exerciseId, value)}</strong>
                  <div className="row">
                    <button type="button" className="icon-btn" aria-label={`Move ${liftName(it.exerciseId, value)} up`} disabled={k === 0}
                      onClick={() => setWorkout(i, { ...w, items: move(w.items, k, -1) })}>↑</button>
                    <button type="button" className="icon-btn" aria-label={`Move ${liftName(it.exerciseId, value)} down`} disabled={k === w.items.length - 1}
                      onClick={() => setWorkout(i, { ...w, items: move(w.items, k, 1) })}>↓</button>
                    <button type="button" className="icon-btn" aria-label={`Remove ${liftName(it.exerciseId, value)}`}
                      onClick={() => setWorkout(i, { ...w, items: w.items.filter((_, j) => j !== k) })}>×</button>
                  </div>
                </div>
                <div className="grid3">
                  <NumField label="Sets" step={1} min={1} value={it.sets} onChange={(v) => setItem(i, k, { sets: Math.min(10, Math.max(1, Math.round(v))) })} />
                  <NumField label="Reps" step={1} min={1} value={it.reps} onChange={(v) => setItem(i, k, { reps: Math.min(50, Math.max(1, Math.round(v))) })} />
                  <NumField label="Rest (s)" step={15} value={it.restSec} onChange={(v) => setItem(i, k, { restSec: Math.min(600, Math.round(v)) })} />
                </div>
              </div>
            ))}
            <button type="button" className="btn add-btn" aria-label={`Add exercise to ${label}`} onClick={() => setPicking(i)}>+ Add exercise</button>
            <div className="row">
              <button type="button" className="btn" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => setWorkouts(move(value.workouts, i, -1))}>↑</button>
              <button type="button" className="btn" aria-label={`Move ${label} down`} disabled={i === value.workouts.length - 1} onClick={() => setWorkouts(move(value.workouts, i, 1))}>↓</button>
              <button type="button" className="btn danger" onClick={() => {
                if (confirmDelete !== w.id) return setConfirmDelete(w.id);
                setConfirmDelete(null);
                setWorkouts(value.workouts.filter((x) => x.id !== w.id));
              }}>{confirmDelete === w.id ? 'Tap again to delete' : `Delete ${label}`}</button>
            </div>
          </section>
        );
      })}
      <button type="button" className="btn" onClick={() => setWorkouts([...value.workouts, { id: newId(), name: '', items: [] }])}>Add workout</button>
      {value.workouts.length > 0 && <p className="muted small">Workouts rotate in this order. Past workouts are kept if you change or delete one.</p>}
      {picking !== null && (
        <ExercisePicker exercises={value.exercises} onClose={() => setPicking(null)}
          onPick={(id) => addItem(picking, id, liftEquipment(id, value))}
          onCreate={(name, equipment) => {
            const id = `c-${newId()}`;
            addItem(picking, id, equipment, [...value.exercises, { id, name, equipment }]);
          }} />
      )}
    </div>
  );
}

function ExercisePicker({ exercises, onPick, onCreate, onClose }: {
  exercises: Draft['exercises']; onPick: (id: string) => void; onCreate: (name: string, eq: LiftEquipment) => void; onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [eq, setEq] = useState<LiftEquipment>('barbell');
  const all = [...LIBRARY, ...exercises];
  const match = (n: string) => n.toLowerCase().includes(q.trim().toLowerCase());

  return (
    <Sheet title="Add exercise" onClose={onClose} full>
      {creating ? (
        <div className="stack">
          <TextField label="Exercise name" value={name} autoFocus onChange={setName} />
          <div className="segmented" role="group" aria-label="Equipment">
            {EQUIPMENT.map((e) => <button key={e.id} type="button" aria-pressed={eq === e.id} onClick={() => setEq(e.id)}>{e.name}</button>)}
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={() => setCreating(false)}>Back</button>
            <button type="button" className="btn primary" disabled={!name.trim() || name.trim().length > 40} onClick={() => onCreate(name.trim(), eq)}>Create and add</button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <TextField label="Search exercises" type="search" value={q} onChange={setQ} />
          <button type="button" className="btn" onClick={() => { setName(q.trim()); setCreating(true); }}>Create exercise</button>
          {EQUIPMENT.map((e) => {
            const list = all.filter((l) => l.equipment === e.id && match(l.name));
            if (!list.length) return null;
            return (
              <div key={e.id}>
                <h3>{e.name}</h3>
                <div className="stack">
                  {list.map((l) => <button key={l.id} type="button" className="btn list-btn" onClick={() => onPick(l.id)}>{l.name}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
