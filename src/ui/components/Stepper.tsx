interface Props {
  value: number;
  step: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  label: string;
}

export default function Stepper({ value, step, min = 0, max = Infinity, onChange, format = String, label }: Props) {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" aria-label={`Decrease ${label}`} disabled={value <= min}
        onClick={() => onChange(Math.max(min, round(value - step)))}>−</button>
      <div className="value num" aria-live="polite">{format(value)}</div>
      <button type="button" className="icon-btn" aria-label={`Increase ${label}`} disabled={value >= max}
        onClick={() => onChange(Math.min(max, round(value + step)))}>+</button>
    </div>
  );
}
