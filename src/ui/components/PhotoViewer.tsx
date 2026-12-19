import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../data/db';
import { deletePhoto } from '../../data/repo';
import { fmtBodyweight, fmtBodyweightChange, type BodyweightUnit, type TrendPoint } from '../../engine';
import { fmtDay } from '../format';
import { usePhotoUrl } from '../photo';
import Sheet from './Sheet';

function Pic({ date, weights, unit, className }: { date: string; weights: TrendPoint[]; unit: BodyweightUnit; className?: string }) {
  const photo = useLiveQuery(() => db.photos.get(date), [date]);
  const url = usePhotoUrl(photo ?? null);
  const w = weights.find((x) => x.date === date);
  if (!url) return <div className={`photo-frame ${className ?? ''}`} />;
  return (
    <div className={`photo-frame ${className ?? ''}`}>
      <img src={url} alt={`Progress photo, ${fmtDay(date)}${w ? `, ${fmtBodyweight(w.kg, unit)}` : ''}`} />
    </div>
  );
}

/** Full-screen view of one progress photo, with Previous/Next through the photo check-ins. */
export function PhotoViewer({ dates, start, weights, unit, onClose, onCompare }: {
  dates: string[]; start: string; weights: TrendPoint[]; unit: BodyweightUnit; onClose: () => void; onCompare: () => void;
}) {
  const [date, setDate] = useState(start);
  const [confirm, setConfirm] = useState(false);
  const i = dates.indexOf(date);
  const w = weights.find((x) => x.date === date);
  const go = (d: string | undefined) => { if (d) { setDate(d); setConfirm(false); } };
  const remove = async () => {
    if (!confirm) { setConfirm(true); return; }
    const next = dates[i + 1] ?? dates[i - 1];
    await deletePhoto(db, date);
    setConfirm(false);
    if (next) setDate(next); else onClose();
  };
  return (
    <Sheet title="Progress photo" onClose={onClose} full>
      <Pic date={date} weights={weights} unit={unit} />
      <p className="num photo-info">
        <strong>{fmtDay(date)}</strong>
        {w && <> · {fmtBodyweight(w.kg, unit)} · trend {fmtBodyweight(w.trendKg, unit)}</>}
      </p>
      <div className="row between">
        <button type="button" className="btn" aria-label="Previous photo" disabled={i <= 0} onClick={() => go(dates[i - 1])}>‹ Previous</button>
        <button type="button" className="btn" aria-label="Next photo" disabled={i < 0 || i >= dates.length - 1} onClick={() => go(dates[i + 1])}>Next ›</button>
      </div>
      <div className="row between">
        {dates.length > 1 && <button type="button" className="btn" onClick={onCompare}>Compare</button>}
        <button type="button" className={`btn${confirm ? ' danger' : ''}`} onClick={remove}>{confirm ? 'Tap again to remove' : 'Remove photo'}</button>
      </div>
    </Sheet>
  );
}

/** Two photos side by side with the weight change between them. */
export function PhotoCompare({ dates, weights, unit, onClose }: {
  dates: string[]; weights: TrendPoint[]; unit: BodyweightUnit; onClose: () => void;
}) {
  const [left, setLeft] = useState(dates[0]);
  const [right, setRight] = useState(dates[dates.length - 1]);
  const [a, b] = left <= right ? [left, right] : [right, left];
  const wa = weights.find((x) => x.date === a), wb = weights.find((x) => x.date === b);
  const pick = (label: string, value: string, set: (d: string) => void) => (
    <label className="field">
      <span className="label">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {dates.map((d) => <option key={d} value={d}>{fmtDay(d)}</option>)}
      </select>
    </label>
  );
  return (
    <Sheet title="Compare photos" onClose={onClose} full>
      <div className="compare">
        <div>{pick('Left photo', left, setLeft)}<Pic date={left} weights={weights} unit={unit} /></div>
        <div>{pick('Right photo', right, setRight)}<Pic date={right} weights={weights} unit={unit} /></div>
      </div>
      {a === b
        ? <p className="muted">Same day — pick two different photos.</p>
        : wa && wb && (
          <p className="num">
            <strong>{fmtDay(b)} vs {fmtDay(a)}: {fmtBodyweightChange(wb.kg - wa.kg, unit)}</strong>
            <br /><span className="muted small">Trend {fmtBodyweightChange(wb.trendKg - wa.trendKg, unit)}</span>
          </p>
        )}
    </Sheet>
  );
}
