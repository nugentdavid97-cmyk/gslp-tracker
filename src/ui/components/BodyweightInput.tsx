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

  const [problem, setProblem] = useState<string | null>(null);
  const report = (kg: number | null, typed: boolean) => {
    setProblem(typed && kg !== null && !validKg(kg) ? 'Enter a weight between 20 and 400 kg (3 st 2 lb to 63 st).' : null);
    onChange(validKg(kg) ? kg : null);
  };
  const note = problem && <p className="error small" role="alert">{problem}</p>;
  if (unit === 'kg') {
    return (
      <>
        <TextField label="Weight (kg)" type="number" value={kgText} autoFocus={autoFocus}
          onChange={(t) => { setKgText(t); const n = parseNum(t); report(n === null ? null : Math.round(n * 10) / 10, t.trim() !== ''); }} />
        {note}
      </>
    );
  }
  const update = (st: string, lb: string) => {
    setStText(st); setLbText(lb);
    const s = parseNum(st);
    const l = lb.trim() === '' ? 0 : parseNum(lb);
    if (l !== null && l >= 14) {
      setProblem('Pounds must be under 14.');
      onChange(null);
      return;
    }
    if (s !== null && !Number.isInteger(s)) {
      setProblem('Enter whole stone, and the rest in pounds.');
      onChange(null);
      return;
    }
    report(s === null || l === null ? null : stLbToKg(s, l), st.trim() !== '');
  };
  return (
    <div className="grid2">
      <TextField label="Stone" type="number" inputMode="numeric" value={stText} autoFocus={autoFocus} onChange={(t) => update(t, lbText)} />
      <TextField label="Pounds" type="number" value={lbText} onChange={(t) => update(stText, t)} />
      {note && <div style={{ gridColumn: '1 / -1' }}>{note}</div>}
    </div>
  );
}
