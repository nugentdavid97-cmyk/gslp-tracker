import { useId, useState } from 'react';

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  suffix?: string;
}

/** Numeric input that lets you type freely and reports only valid numbers. */
export default function NumField({ label, value, onChange, step = 0.25, min = 0, suffix }: Props) {
  const id = useId();
  const [text, setText] = useState(String(value));
  // Follow outside changes to value during render (not in an effect), and only when value really
  // changes, so a late effect can never overwrite what has just been typed.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <div className="row">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== '' && Number.isFinite(n) && n >= min) onChange(n);
          }}
        />
        {suffix && <span className="muted">{suffix}</span>}
      </div>
    </label>
  );
}
