import { useEffect, useRef, useState } from 'react';
import { db } from '../../data/db';
import { saveProfile } from '../../data/repo';
import { ACTIVITY, targets, type Activity, type Profile } from '../../engine';
import { fmtDay, fmtInt } from '../format';
import { applyTheme } from '../theme';
import ColourPicker from './ColourPicker';
import NumField from './NumField';
import TextField from './TextField';

const RATES = [0, 0.25, 0.5, 0.75, 1];
const CM_PER_IN = 2.54;

export default function ProfileCard({ profile, trendKg, today }: { profile: Profile; trendKg: number | null; today: string }) {
  const [draft, setDraft] = useState<Profile>(profile);
  const totalIn = draft.heightCm ? Math.round((draft.heightCm / CM_PER_IN) * 10) / 10 : 0;
  const [ft, setFt] = useState(Math.floor(totalIn / 12));
  const [inch, setInch] = useState(Math.round((totalIn - Math.floor(totalIn / 12) * 12) * 10) / 10);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  // Colours preview as you pick them; leaving without saving puts the saved colour back.
  const savedTheme = useRef(profile.theme);
  useEffect(() => () => applyTheme(savedTheme.current), []);

  const setHeight = (f: number, i: number) => {
    setFt(f); setInch(i);
    const cm = (f * 12 + i) * CM_PER_IN;
    setDraft((d) => ({ ...d, heightCm: cm > 0 ? Math.round(cm * 10) / 10 : undefined }));
    setMsg(null);
  };
  const set = (patch: Partial<Profile>) => { setDraft((d) => ({ ...d, ...patch })); setMsg(null); };
  const t = targets(draft, trendKg, today);
  const complete = draft.sex && draft.dob && draft.heightCm && draft.activity;

  const save = async () => {
    try {
      const name = draft.name?.trim();
      // A target adjusted from your logs no longer fits once activity, height or age details change.
      const changed = draft.activity !== profile.activity || draft.heightCm !== profile.heightCm || draft.dob !== profile.dob || draft.sex !== profile.sex;
      const next = changed ? (({ kcalTarget: _k, ...rest }) => rest)(draft) : draft;
      await saveProfile(db, { ...next, name: name || undefined });
      if (changed) setDraft(next);
      applyTheme(draft.theme);
      savedTheme.current = draft.theme;
      setMsg({ text: 'Saved.' });
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    }
  };

  return (
    <details className="section">
      <summary>Profile &amp; targets</summary>
      <div className="body">
        <TextField label="Name" value={draft.name ?? ''} onChange={(name) => set({ name })} />
        <div className="segmented" role="group" aria-label="Bodyweight unit">
          <button type="button" aria-pressed={(draft.bodyweightUnit ?? 'kg') === 'kg'} onClick={() => set({ bodyweightUnit: 'kg' })}>kg</button>
          <button type="button" aria-pressed={draft.bodyweightUnit === 'st'} onClick={() => set({ bodyweightUnit: 'st' })}>st &amp; lb</button>
        </div>
        <div className="segmented" role="group" aria-label="Sex">
          <button type="button" aria-pressed={draft.sex === 'male'} onClick={() => set({ sex: 'male' })}>Male</button>
          <button type="button" aria-pressed={draft.sex === 'female'} onClick={() => set({ sex: 'female' })}>Female</button>
        </div>
        <label className="field">
          <span>Date of birth</span>
          <input type="date" value={draft.dob ?? ''} max={today} onChange={(e) => set({ dob: e.target.value || undefined })} />
        </label>
        <div className="grid2">
          <NumField label="Height (ft)" step={1} value={ft} onChange={(v) => setHeight(Math.round(v), inch)} />
          <NumField label="Height (in)" step={0.5} value={inch} onChange={(v) => setHeight(ft, Math.min(11.9, v))} />
        </div>
        <label className="field">
          <span>Activity level</span>
          <select value={draft.activity ?? ''} onChange={(e) => set({ activity: (e.target.value || undefined) as Activity | undefined })}>
            <option value="" disabled>Choose…</option>
            {(Object.keys(ACTIVITY) as Activity[]).map((a) => <option key={a} value={a}>{ACTIVITY[a].label}</option>)}
          </select>
        </label>
        {draft.activity && <p className="muted small">{ACTIVITY[draft.activity].hint}</p>}
        <label className="field">
          <span>Weekly weight loss</span>
          <select value={String(draft.rateKgPerWeek)} onChange={(e) => set({ rateKgPerWeek: Number(e.target.value) })}>
            {RATES.map((r) => <option key={r} value={String(r)}>{r === 0 ? '0 kg (maintain)' : `${r} kg`}</option>)}
          </select>
        </label>
        <NumField label="Protein (g per kg bodyweight)" step={0.1} value={draft.proteinPerKg}
          onChange={(v) => set({ proteinPerKg: Math.min(4, v) })} />

        <div className="card targets" role="status" aria-label="Your targets" style={{ background: 'var(--surface-2)' }}>
          {t ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 18 }} className="num">{fmtInt(t.calories)} kcal · {t.protein} g protein</div>
              <div className="muted small num">BMR {fmtInt(t.bmr)} kcal · Maintenance {fmtInt(t.maintenance)} kcal</div>
              {t.capped && (
                <div className="muted small">Capped at your BMR — a slower loss rate is safer.</div>
              )}
              {t.adjusted && draft.kcalTarget ? (
                <>
                  <div className="muted small">Calories adjusted from your own logs on {fmtDay(draft.kcalTarget.on)}.</div>
                  <button type="button" className="btn small-btn" onClick={async () => {
                    const { kcalTarget: _k, ...rest } = draft;
                    const { kcalTarget: _s, ...saved } = profile;
                    setDraft(rest);
                    await saveProfile(db, saved);
                  }}>Use the formula instead</button>
                </>
              ) : <div className="muted small">Estimate from the Mifflin-St Jeor formula — not medical advice.</div>}
            </>
          ) : (
            <div className="muted">{complete ? 'Log your weight on Home to see your targets.' : 'Fill in your details to see your targets.'}</div>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={draft.showPhotos === true} onChange={(e) => set({ showPhotos: e.target.checked })} />
          <span>Show photos <span className="muted small">— progress photos on the bodyweight chart. Off keeps them hidden if you hand your phone to someone.</span></span>
        </label>
        <h3>Colour</h3>
        <ColourPicker value={draft.theme ?? 'red'} onChange={(theme) => { set({ theme }); applyTheme(theme); }} />
        <button type="button" className="btn primary" onClick={save}>Save profile</button>
        {msg && <p className={msg.error ? 'error' : 'muted small'}>{msg.text}</p>}
      </div>
    </details>
  );
}
