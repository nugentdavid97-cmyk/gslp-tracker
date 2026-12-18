import { useState } from 'react';
import { db } from '../../data/db';
import { savePlan } from '../../data/repo';
import type { PlanConfig } from '../../engine';
import PlanBuilder from './PlanBuilder';

type Draft = Pick<PlanConfig, 'workouts' | 'exercises'>;
const NAMES = { gslp: 'the GSLP preset', custom: 'your own plan' } as const;

export const planReady = (d: Draft) => d.workouts.every((w) => w.name.trim() && w.name.trim().length <= 40 && w.items.length > 0);

/** Settings → Plan: choose GSLP or your own plan, and edit your own workouts. */
export default function PlanCard({ plan }: { plan: PlanConfig }) {
  const [draft, setDraft] = useState<Draft>({ workouts: plan.workouts, exercises: plan.exercises });
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const switchTo = async (mode: PlanConfig['mode']) => {
    if (mode === plan.mode) return;
    if (!confirm(`Switch to ${NAMES[mode]}? Your workout history is kept.`)) return;
    try {
      await savePlan(db, { ...plan, mode });
      setMsg(null);
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    }
  };
  const save = async () => {
    try {
      await savePlan(db, { ...plan, exercises: draft.exercises, workouts: draft.workouts.map((w) => ({ ...w, name: w.name.trim() })) });
      setMsg({ text: 'Plan saved.' });
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    }
  };

  return (
    <details className="section">
      <summary>Plan</summary>
      <div className="body">
        <div className="segmented" role="group" aria-label="Plan type">
          <button type="button" aria-pressed={plan.mode === 'gslp'} onClick={() => switchTo('gslp')}>GSLP preset</button>
          <button type="button" aria-pressed={plan.mode === 'custom'} onClick={() => switchTo('custom')}>My own plan</button>
        </div>
        <p className="muted small">
          {plan.mode === 'gslp'
            ? 'The app picks your weights and adds weight when you succeed.'
            : 'Your workouts, your weights — each exercise starts from what you lifted last time.'}
        </p>
        {plan.mode === 'custom' && (
          <>
            <PlanBuilder value={draft} onChange={(d) => { setDraft(d); setMsg(null); }} />
            <button type="button" className="btn primary" disabled={!planReady(draft)} onClick={save}>Save plan</button>
            {!planReady(draft) && <p className="muted small">Each workout needs a name and at least one exercise.</p>}
          </>
        )}
        {msg && <p className={msg.error ? 'error' : 'muted small'}>{msg.text}</p>}
      </div>
    </details>
  );
}
