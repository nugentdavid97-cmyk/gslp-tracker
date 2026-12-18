interface Props {
  value: number;
  step: number;
  min?: number;
  max?: number;
  /** If given, the stepper moves through these (ascending) values instead of adding step. */
  values?: number[];
  onChange: (v: number) => void;
  format?: (v: number) => string;
  label: string;
}

export default function Stepper({ value, step, min = 0, max = Infinity, values, onChange, format = String, label }: Props) {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const down = values
    ? [...values].reverse().find((v) => v < value)
    : value > min ? Math.max(min, round(value - step)) : undefined;
  const up = values
    ? values.find((v) => v > value)
    : value < max ? Math.min(max, round(value + step)) : undefined;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" aria-label={`Decrease ${label}`} disabled={down === undefined}
        onClick={() => down !== undefined && onChange(down)}>−</button>
      <div className="value num" aria-live="polite">{format(value)}</div>
      <button type="button" className="icon-btn" aria-label={`Increase ${label}`} disabled={up === undefined}
        onClick={() => up !== undefined && onChange(up)}>+</button>
    </div>
  );
}
