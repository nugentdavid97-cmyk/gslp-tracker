import { useEffect, useId, useState } from 'react';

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
  useEffect(() => {
    setText((t) => (Number(t) === value ? t : String(value)));
  }, [value]);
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
