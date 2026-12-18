import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { completeSetup } from '../../data/repo';
import {
  ACTIVITY, defaultPlan, defaultProfile, defaultSettings, EXERCISE_IDS, EXERCISES, targets,
  type Activity, type BodyweightUnit, type PlanConfig, type Profile, type Settings, type Sex, type ThemeId,
} from '../../engine';
import BackupCard from '../components/BackupCard';
import BodyweightInput from '../components/BodyweightInput';
import ColourPicker from '../components/ColourPicker';
import NumField from '../components/NumField';
import PlanBuilder from '../components/PlanBuilder';
import TextField from '../components/TextField';
import { fmtInt, localDate } from '../format';
import { applyTheme, storedThemeId } from '../theme';

const STEPS = 6;
const RATES = [0, 0.25, 0.5, 0.75, 1];
const CM_PER_IN = 2.54;

export default function Setup() {
  const navigate = useNavigate();
  const today = localDate();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [sex, setSex] = useState<Sex | undefined>();
  const [dob, setDob] = useState('');
  const [ft, setFt] = useState(0);
  const [inch, setInch] = useState(0);
  const [unit, setUnit] = useState<BodyweightUnit>('kg');
  const [kg, setKg] = useState<number | null>(null);
  const [activity, setActivity] = useState<Activity | undefined>();
  const [rate, setRate] = useState(0.5);
  const [mode, setMode] = useState<PlanConfig['mode'] | null>(null);
  const [plan, setPlan] = useState<Pick<PlanConfig, 'workouts' | 'exercises'>>({ workouts: [], exercises: [] });
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [theme, setTheme] = useState<ThemeId>(storedThemeId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Move focus to each new step's heading so screen readers announce it (not on first load).
  const main = useRef<HTMLElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) { moved.current = true; return; }
    main.current?.querySelector<HTMLElement>('h1')?.focus();
  }, [step]);

  const cm = Math.round((ft * 12 + inch) * CM_PER_IN * 10) / 10;
  const profile: Profile = {
    ...defaultProfile(), name: name.trim(), theme, bodyweightUnit: unit, sex, dob: dob || undefined,
    heightCm: cm, activity, rateKgPerWeek: rate,
  };
  const planOk = mode === 'gslp' || (mode === 'custom' && plan.workouts.length > 0
    && plan.workouts.every((w) => w.name.trim() && w.name.trim().length <= 40 && w.items.length > 0));
  const valid: Record<number, boolean> = {
    1: true,
    2: name.trim().length >= 1 && name.trim().length <= 30 && Boolean(sex) && Boolean(dob) && dob < today && cm >= 100 && cm <= 250,
    3: kg !== null,
    4: Boolean(activity),
    5: planOk,
    6: true,
  };
  const t = kg !== null ? targets(profile, kg, today) : null;

  const finish = async () => {
    if (busy || kg === null || !mode) return;
    setBusy(true);
    setError(null);
    try {
      const fullPlan: PlanConfig = mode === 'gslp' ? defaultPlan() : {
        mode, exercises: plan.exercises, workouts: plan.workouts.map((w) => ({ ...w, name: w.name.trim() })),
      };
      await completeSetup(db, { settings, plan: fullPlan, profile, weighIn: { date: today, kg } });
      applyTheme(theme);
      navigate('/', { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="page setup" ref={main}>
      <div className="progress" aria-hidden="true"><div style={{ width: `${(step / STEPS) * 100}%` }} /></div>
      <p className="muted small">Step {step} of {STEPS}</p>

      {step === 1 && (
        <>
          <h1 tabIndex={-1}>Lifts</h1>
          <section className="card hero">
            <h3>Let&apos;s set up your app</h3>
            <p className="muted">It takes about a minute. Everything stays on this phone.</p>
            <button type="button" className="btn primary big" onClick={() => setStep(2)}>Get started</button>
          </section>
          <BackupCard canExport={false} onImported={() => navigate('/', { replace: true })} />
        </>
      )}

      {step === 2 && (
        <>
          <h1 tabIndex={-1}>About you</h1>
          <TextField label="Name" value={name} autoFocus onChange={setName} />
          <div className="segmented" role="group" aria-label="Sex">
            <button type="button" aria-pressed={sex === 'male'} onClick={() => setSex('male')}>Male</button>
            <button type="button" aria-pressed={sex === 'female'} onClick={() => setSex('female')}>Female</button>
          </div>
          <p className="muted small">Used only to estimate your calorie needs.</p>
          <label className="field">
            <span>Date of birth</span>
            <input type="date" value={dob} max={today} onChange={(e) => setDob(e.target.value)} />
          </label>
          <div className="grid2">
            <NumField label="Height (ft)" step={1} value={ft} onChange={(v) => setFt(Math.round(v))} />
            <NumField label="Height (in)" step={0.5} value={inch} onChange={(v) => setInch(Math.min(11.9, v))} />
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h1 tabIndex={-1}>Your bodyweight</h1>
          <div className="segmented" role="group" aria-label="Bodyweight unit">
            <button type="button" aria-pressed={unit === 'kg'} onClick={() => setUnit('kg')}>kg</button>
            <button type="button" aria-pressed={unit === 'st'} onClick={() => setUnit('st')}>st &amp; lb</button>
          </div>
          <BodyweightInput key={unit} unit={unit} initialKg={kg} onChange={setKg} />
          <p className="muted small">This is your first weigh-in. Lifting weights are always in kg.</p>
        </>
      )}

      {step === 4 && (
        <>
          <h1 tabIndex={-1}>Your goal</h1>
          <label className="field">
            <span>Activity level</span>
            <select value={activity ?? ''} onChange={(e) => setActivity((e.target.value || undefined) as Activity | undefined)}>
              <option value="" disabled>Choose…</option>
              {(Object.keys(ACTIVITY) as Activity[]).map((a) => <option key={a} value={a}>{ACTIVITY[a].label}</option>)}
            </select>
          </label>
          {activity && <p className="muted small">{ACTIVITY[activity].hint}</p>}
          <label className="field">
            <span>Weekly weight loss</span>
            <select value={String(rate)} onChange={(e) => setRate(Number(e.target.value))}>
              {RATES.map((r) => <option key={r} value={String(r)}>{r === 0 ? '0 kg (maintain)' : `${r} kg`}</option>)}
            </select>
          </label>
          <div className="card targets" role="status" aria-label="Your targets" style={{ background: 'var(--surface-2)' }}>
            {t ? (
              <>
                <div style={{ fontWeight: 700, fontSize: 18 }} className="num">{fmtInt(t.calories)} kcal · {t.protein} g protein a day</div>
                {t.capped && <div className="muted small">Capped at your BMR — a slower loss rate is safer.</div>}
                <div className="muted small">Estimate from the Mifflin-St Jeor formula — not medical advice.</div>
              </>
            ) : <div className="muted">Choose your activity level to see your targets.</div>}
          </div>
        </>
      )}

      {step === 5 && (
        <>
          <h1 tabIndex={-1}>Your plan</h1>
          <button type="button" className="choice" aria-pressed={mode === 'gslp'} onClick={() => setMode('gslp')}>
            <strong>GSLP preset</strong>
            <span className="muted small">The app picks your weights and adds weight when you succeed.</span>
          </button>
          <button type="button" className="choice" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
            <strong>My own plan</strong>
            <span className="muted small">Your workouts, your weights — you decide when to go up.</span>
          </button>
          {mode === 'gslp' && (
            <section className="stack">
              <h2>Starting weights</h2>
              <p className="muted small">Not sure? Start light — the app adds weight every time you succeed. The bar, plates and equipment can be changed in Settings.</p>
              {EXERCISE_IDS.map((id) => (
                <NumField key={id} label={`${EXERCISES[id].name} start (kg)`} value={settings.exercises[id].startKg}
                  suffix={EXERCISES[id].perDumbbell ? 'each' : undefined}
                  onChange={(v) => setSettings((s) => ({ ...s, exercises: { ...s.exercises, [id]: { ...s.exercises[id], startKg: v } } }))} />
              ))}
            </section>
          )}
          {mode === 'custom' && (
            <section className="stack">
              <h2>Your workouts</h2>
              <p className="muted small">Add at least one workout with an exercise. You can add more later in Settings.</p>
              <PlanBuilder value={plan} onChange={setPlan} />
            </section>
          )}
        </>
      )}

      {step === 6 && (
        <>
          <h1 tabIndex={-1}>Pick a colour</h1>
          <ColourPicker value={theme} onChange={(id) => { setTheme(id); applyTheme(id); }} />
          <p className="muted small">You can change this any time in Settings.</p>
          {error && <p className="error">{error}</p>}
        </>
      )}

      {step > 1 && (
        <div className="row setup-nav">
          <button type="button" className="btn" onClick={() => setStep(step - 1)}>Back</button>
          {step < STEPS
            ? <button type="button" className="btn primary" disabled={!valid[step]} onClick={() => setStep(step + 1)}>Next</button>
            : <button type="button" className="btn primary" disabled={busy} onClick={finish}>Finish</button>}
        </div>
      )}
    </main>
  );
}
