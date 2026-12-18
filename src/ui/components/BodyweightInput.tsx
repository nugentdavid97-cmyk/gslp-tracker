import { useState } from 'react';
import { kgToStLb, stLbToKg, type BodyweightUnit } from '../../engine';
import TextField, { parseNum } from './TextField';

export const validKg = (kg: number | null): kg is number => kg !== null && kg >= 20 && kg <= 400;

/** Bodyweight typed in kg or stone & pounds; reports kg (to 0.1) or null while incomplete or out of range. */
export default function BodyweightInput({ unit, initialKg, onChange, autoFocus }: {
  unit: BodyweightUnit; initialKg: number | null; onChange: (kg: number | null) => void; autoFocus?: boolean;
}) {
  const sl = initialKg !== null ? kgToStLb(initialKg) : null;
  const [kgText, setKgText] = useState(initialKg !== null ? String(initialKg) : '');
  const [stText, setStText] = useState(sl ? String(sl.st) : '');
  const [lbText, setLbText] = useState(sl ? String(sl.lb) : '');

  const report = (kg: number | null) => onChange(validKg(kg) ? kg : null);
  if (unit === 'kg') {
    return (
      <TextField label="Weight (kg)" type="number" value={kgText} autoFocus={autoFocus}
        onChange={(t) => { setKgText(t); const n = parseNum(t); report(n === null ? null : Math.round(n * 10) / 10); }} />
    );
  }
  const update = (st: string, lb: string) => {
    setStText(st); setLbText(lb);
    const s = parseNum(st);
    const l = lb.trim() === '' ? 0 : parseNum(lb);
    report(s === null || l === null || l >= 14 || !Number.isInteger(s) ? null : stLbToKg(s, l));
  };
  return (
    <div className="grid2">
      <TextField label="Stone" type="number" inputMode="numeric" value={stText} autoFocus={autoFocus} onChange={(t) => update(t, lbText)} />
      <TextField label="Pounds" type="number" value={lbText} onChange={(t) => update(stText, t)} />
    </div>
  );
}
