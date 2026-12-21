import { useEffect, useRef, useState } from 'react';

/** True when animations should play: the browser supports media queries and Reduce Motion is off. */
export function motionOK(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A number that counts from its last value to the new one. Shows the final value straight away without motion. */
export function CountUp({ value, format = (n) => String(Math.round(n)), ms = 600 }: {
  value: number; format?: (n: number) => string; ms?: number;
}) {
  const [shown, setShown] = useState(motionOK() ? 0 : value);
  const from = useRef(shown);
  useEffect(() => {
    if (!motionOK()) { setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      const n = a + (value - a) * eased;
      from.current = n;
      setShown(n);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{format(shown)}</>;
}

/** A ring that fills to value / max; over the max it turns the warning colour. */
export function Ring({ value, max, label, size = 116, stroke = 10, children }: {
  value: number; max: number; label: string; size?: number; stroke?: number; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const frac = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className={`ring${value > max ? ' over' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}
        role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}
        aria-valuetext={value > max ? `${value} of ${max}, ${value - max} over` : undefined}>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none"
          pathLength={1} strokeDasharray="1" strokeDashoffset={1 - frac} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-inner">{children}</div>
    </div>
  );
}
