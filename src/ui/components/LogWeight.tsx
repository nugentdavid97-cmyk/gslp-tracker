import { useState } from 'react';
import { db } from '../../data/db';
import { logWeight } from '../../data/repo';
import { fmtDay, fmtKg } from '../format';
import type { TrendPoint } from '../../engine';
import Sheet from './Sheet';

const valid = (n: number) => Number.isFinite(n) && n >= 20 && n <= 400;

export default function LogWeight({ weights, trendKg, today }: { weights: TrendPoint[]; trendKg: number | null; today: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const last = weights.at(-1);
  const kg = Number(text);

  const show = () => { setText(last ? String(last.kg) : ''); setError(null); setOpen(true); };
  const save = async () => {
    try {
      await logWeight(db, today, Math.round(kg * 10) / 10);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="card">
      <div className="row between">
        <div>
          <div className="label muted small">Bodyweight</div>
          <div className="num" style={{ fontWeight: 700, fontSize: 18 }}>
            {last ? (last.date === today ? `${fmtKg(last.kg)} kg today` : `${fmtKg(last.kg)} kg · ${fmtDay(last.date)}`) : 'No weigh-ins yet'}
          </div>
          {trendKg !== null && weights.length > 1 && <div className="muted small num">Trend {fmtKg(trendKg)} kg</div>}
        </div>
        <button type="button" className="btn" onClick={show}>Log weight</button>
      </div>
      {open && (
        <Sheet title="Log weight" onClose={() => setOpen(false)}>
          <label className="field">
            <span>Weight (kg)</span>
            <input type="number" inputMode="decimal" step="0.1" min="20" max="400" value={text} autoFocus
              onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="muted small">Saved for {fmtDay(today)}. Logging again today replaces it.</p>
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn primary" disabled={!valid(kg) || text === ''} onClick={save}>Save</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
