import { useEffect, useRef, useState } from 'react';
import { db } from '../../data/db';
import { BackupError, buildExport, importData, markExported } from '../../data/backup';
import { addOverride, saveSettings, SettingsError } from '../../data/repo';
import {
  applyPreset, currentPreset, defaultSettings, EXERCISE_IDS, EXERCISES, loadableWeights, microIncrementKg, rangeKg, smallestStepKg,
  type BarbellEquipment, type EquipmentId, type ExerciseId, type Settings as S,
} from '../../engine';
import NumField from '../components/NumField';
import ProfileCard from '../components/ProfileCard';
import { fmtKg, newId } from '../format';
import { useAppData } from '../useAppData';

const MAIN = EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'main');
const ACCESSORIES = EXERCISE_IDS.filter((id) => EXERCISES[id].kind === 'accessory');
const FIXED: { id: Exclude<EquipmentId, 'barbell'>; name: string }[] = [
  { id: 'pulldownStack', name: 'Lat pulldown stack' },
  { id: 'cableStack', name: 'Cable stack' },
  { id: 'dumbbells', name: 'Dumbbells (each)' },
];

function setEx(s: S, id: ExerciseId, patch: Partial<S['exercises'][ExerciseId]>): S {
  return { ...s, exercises: { ...s.exercises, [id]: { ...s.exercises[id], ...patch } } };
}

export default function Settings() {
  const { ready, settings, profile, trendKg, today } = useAppData();
  const firstRun = ready && !settings;
  const [draft, setDraft] = useState<S | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [gen, setGen] = useState(0); // remounts local editors after an import
  const base = useRef<string | null>(null);

  // Load settings, and follow changes made elsewhere (e.g. an import) unless there are unsaved edits.
  useEffect(() => {
    if (!ready) return;
    const next = settings ?? defaultSettings();
    const json = JSON.stringify(next);
    const prev = base.current;
    base.current = json;
    setDraft((d) => (d === null || JSON.stringify(d) === prev ? next : d));
  }, [ready, settings]);

  if (!draft) return <main className="page"><h1>Settings</h1></main>;

  const dirty = firstRun || JSON.stringify(draft) !== JSON.stringify(settings);
  const update = (next: S) => { setDraft(next); setSaved(false); setSaveError(null); };
  const save = async () => {
    try {
      await saveSettings(db, draft);
      setSaved(true);
    } catch (e) {
      setSaveError(e instanceof SettingsError ? e.message : 'Could not save settings.');
    }
  };
  // After an import, drop any unsaved edits so Save can't overwrite the restored settings.
  const onImported = () => { base.current = null; setDraft(null); setGen((g) => g + 1); setSaved(false); setSaveError(null); };
  const preset = currentPreset(draft);
  const micro = microIncrementKg(draft.equipment.barbell);
  const bar = draft.equipment.barbell as BarbellEquipment;

  return (
    <main className="page">
      <h1>Settings</h1>
      {firstRun && (
        <div className="card hero">
          <h3>Welcome</h3>
          <p className="muted">Set your starting weights, then save. Everything else has sensible defaults you can change later.</p>
        </div>
      )}

      <details className="section" open={firstRun}>
        <summary>Starting weights</summary>
        <div className="body">
          {!firstRun && <p className="muted small">Changing a starting weight replays your whole history from the new value.</p>}
          {EXERCISE_IDS.map((id) => (
            <NumField key={id} label={`${EXERCISES[id].name} start (kg)`} value={draft.exercises[id].startKg}
              suffix={EXERCISES[id].perDumbbell ? 'each' : undefined}
              onChange={(v) => update(setEx(draft, id, { startKg: v }))} />
          ))}
        </div>
      </details>

      <details className="section">
        <summary>Progression</summary>
        <div className="body">
          <div className="segmented" role="group" aria-label="Progression mode">
            <button type="button" aria-pressed={preset === 'standard'} onClick={() => update(applyPreset(draft, 'standard'))}>Standard</button>
            <button type="button" aria-pressed={preset === 'micro'} disabled={micro === null} onClick={() => update(applyPreset(draft, 'micro'))}>Microloading</button>
          </div>
          <p className="muted small">
            {micro === null
              ? 'Microloading needs plates under 1.25 kg. Add them under Equipment to turn it on.'
              : `Microloading adds ${fmtKg(micro)} kg to bench, OHP and row after every success.`}
            {preset === 'custom' && ' You have custom increments.'}
          </p>
          {MAIN.map((id) => (
            <div key={id} className="card" style={{ background: 'var(--surface-2)' }}>
              <h3>{EXERCISES[id].name}</h3>
              <div className="grid2">
                <NumField label="Increase (kg)" value={draft.exercises[id].incrementKg} onChange={(v) => update(setEx(draft, id, { incrementKg: v }))} />
                <NumField label="Successes needed" step={1} min={1} value={draft.exercises[id].sessionsPerIncrease}
                  onChange={(v) => update(setEx(draft, id, { sessionsPerIncrease: Math.max(1, Math.round(v)) }))} />
              </div>
            </div>
          ))}
          <NumField label="Deload after a failed set (%)" step={1} value={Math.round(draft.deloadPct * 100)}
            onChange={(v) => update({ ...draft, deloadPct: Math.min(50, v) / 100 })} />
        </div>
      </details>

      <details className="section">
        <summary>Equipment</summary>
        <div className="body">
          <NumField label="Bar weight (kg)" value={bar.barKg}
            onChange={(v) => update({ ...draft, equipment: { ...draft.equipment, barbell: { ...bar, barKg: v } } })} />
          <h2>Plates (pairs)</h2>
          {bar.plates.map((p, i) => (
            <div key={i} className="row">
              <NumField label="Plate (kg)" min={0.1} value={p.kg} onChange={(v) => update({ ...draft, equipment: { ...draft.equipment,
                barbell: { ...bar, plates: bar.plates.map((q, j) => (j === i ? { ...q, kg: v } : q)) } } })} />
              <NumField label="Pairs" step={1} value={p.pairs} onChange={(v) => update({ ...draft, equipment: { ...draft.equipment,
                barbell: { ...bar, plates: bar.plates.map((q, j) => (j === i ? { ...q, pairs: Math.round(v) } : q)) } } })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${fmtKg(p.kg)} kg plates`} style={{ alignSelf: 'flex-end' }}
                onClick={() => update({ ...draft, equipment: { ...draft.equipment, barbell: { ...bar, plates: bar.plates.filter((_, j) => j !== i) } } })}>×</button>
            </div>
          ))}
          <button type="button" className="btn" onClick={() => update({ ...draft, equipment: { ...draft.equipment,
            barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }].sort((a, b) => b.kg - a.kg) } } })}>Add plate size</button>
          {FIXED.map(({ id, name }) => (
            <FixedEditor key={`${id}-${gen}`} name={name} eq={draft.equipment[id]}
              onChange={(weightsKg) => update({ ...draft, equipment: { ...draft.equipment, [id]: { kind: 'fixed', weightsKg } } })} />
          ))}
        </div>
      </details>

      <details className="section">
        <summary>Rest timers</summary>
        <div className="body">
          {EXERCISE_IDS.map((id) => (
            <NumField key={id} label={`${EXERCISES[id].name} (seconds)`} step={15} value={draft.exercises[id].restSec}
              onChange={(v) => update(setEx(draft, id, { restSec: Math.round(v) }))} />
          ))}
        </div>
      </details>

      <details className="section">
        <summary>Accessories</summary>
        <div className="body">
          {ACCESSORIES.map((id) => (
            <label key={id} className="toggle">
              <span>{EXERCISES[id].name}</span>
              <input type="checkbox" checked={draft.exercises[id].enabled} onChange={(e) => update(setEx(draft, id, { enabled: e.target.checked }))} />
            </label>
          ))}
        </div>
      </details>

      {dirty && (
        <div className="row">
          <button type="button" className="btn primary big" onClick={save}>Save</button>
        </div>
      )}
      {saveError && <p className="error">{saveError}</p>}
      {saved && !dirty && <p className="muted small">Saved.</p>}

      {settings && <ProfileCard key={gen} profile={profile} trendKg={trendKg} today={today} />}
      {settings && <OverrideCard />}
      <BackupCard canExport={Boolean(settings)} onImported={onImported} />
    </main>
  );
}

function OverrideCard() {
  const { derived } = useAppData();
  const [exerciseId, setExerciseId] = useState<ExerciseId>('bench');
  const [kg, setKg] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const current = derived?.state[exerciseId].workingKg ?? 0;
  const value = kg ?? current;
  return (
    <section className="card">
      <h3>Set working weight now</h3>
      <p className="muted small">Overrides the next weight for one exercise. Progression continues from here.</p>
      <label className="field">
        <span>Exercise</span>
        <select aria-label="Exercise" value={exerciseId} onChange={(e) => { setExerciseId(e.target.value as ExerciseId); setKg(null); setDone(null); }}>
          {EXERCISE_IDS.map((id) => <option key={id} value={id}>{EXERCISES[id].name}</option>)}
        </select>
      </label>
      <NumField label="New working weight (kg)" value={value} onChange={setKg} />
      <button type="button" className="btn" onClick={async () => {
        await addOverride(db, { id: newId(), exerciseId, weightKg: value, at: new Date().toISOString() });
        setDone(`${EXERCISES[exerciseId].name} set to ${fmtKg(value)} kg`);
        setKg(null);
      }}>Set weight</button>
      {done && <p className="muted small">{done}</p>}
    </section>
  );
}

function BackupCard({ canExport, onImported }: { canExport: boolean; onImported: () => void }) {
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    try {
      const built = await buildExport(db);
      const name = `gslp-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([built.text], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'GSLP backup' });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      await markExported(db, built);
      setMsg({ text: 'Backup exported. Save it somewhere safe, like iCloud Drive.' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setMsg({ text: (e as Error).message, error: true });
    }
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const text = await f.text();
      if (!confirm('Replace ALL data on this phone with this backup?')) return;
      await importData(db, text);
      onImported();
      setMsg({ text: 'Backup restored.' });
    } catch (e) {
      setMsg({ text: e instanceof BackupError ? e.message : 'Could not read that file.', error: true });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section className="card">
      <h3>{canExport ? 'Backup' : 'Restore from a backup'}</h3>
      <p className="muted small">
        {canExport
          ? 'Your data only lives on this phone. Deleting the app deletes it. Export regularly.'
          : 'New phone or reinstalled? Import your backup file instead of setting up from scratch.'}
      </p>
      <div className="grid2">
        {canExport && <button type="button" className="btn primary" onClick={doExport}>Export</button>}
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Import</button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={(e) => doImport(e.target.files?.[0])} />
      {msg && <p className={msg.error ? 'error' : 'muted small'}>{msg.text}</p>}
    </section>
  );
}

/** Lightest / heaviest / step editor that keeps its own values while you type. */
function FixedEditor({ name, eq, onChange }: { name: string; eq: S['equipment'][EquipmentId]; onChange: (weightsKg: number[]) => void }) {
  const w = loadableWeights(eq);
  const [vals, setVals] = useState({ lo: w[0], hi: w[w.length - 1], step: smallestStepKg(eq) || 1 });
  const set = (patch: Partial<typeof vals>) => {
    const next = { ...vals, ...patch };
    setVals(next);
    if (next.step > 0 && next.hi >= next.lo) onChange(rangeKg(next.lo, next.hi, next.step));
  };
  return (
    <div className="card" style={{ background: 'var(--surface-2)' }}>
      <h3>{name}</h3>
      <div className="row">
        <NumField label="Lightest" value={vals.lo} onChange={(lo) => set({ lo })} />
        <NumField label="Heaviest" value={vals.hi} onChange={(hi) => set({ hi })} />
        <NumField label="Step" min={0.25} value={vals.step} onChange={(step) => set({ step })} />
      </div>
    </div>
  );
}
