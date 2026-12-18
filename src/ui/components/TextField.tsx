import { useId } from 'react';

/** A labelled text or number input whose raw text the parent owns (so it can be blank). */
export default function TextField({ label, value, onChange, type = 'text', inputMode, placeholder, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'number' | 'date' | 'search';
  inputMode?: 'decimal' | 'numeric' | 'text' | 'search'; placeholder?: string; autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type={type} inputMode={inputMode ?? (type === 'number' ? 'decimal' : undefined)} step="any"
        value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A non-negative finite number from typed text, or null. */
export const parseNum = (t: string): number | null => {
  if (t.trim() === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
