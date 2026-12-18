import { useEffect, useRef, useState } from 'react';
import { beep } from '../beep';
import { fmtTime } from '../format';
import { adjust, remainingSec, type Timer } from '../timer';

interface Props { timer: Timer; onChange: (t: Timer | null) => void }

export default function RestTimer({ timer, onChange }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const beeped = useRef(false);
  useEffect(() => {
    beeped.current = remainingSec(timer, Date.now()) === 0;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  const left = remainingSec(timer, now);
  useEffect(() => {
    if (left === 0 && !beeped.current) {
      beeped.current = true;
      if (document.visibilityState === 'visible') beep();
    }
  }, [left]);

  const pct = timer.totalSec > 0 ? Math.min(100, ((timer.totalSec - left) / timer.totalSec) * 100) : 100;
  return (
    <div className="rest-bar" role="timer" aria-live="off">
      <div className="inner">
        <div className="row between">
          <div>
            <div className="muted small">{left === 0 ? 'Rest over — go' : 'Rest'}</div>
            <div className={`rest-time num${left === 0 ? ' over' : ''}`}>{fmtTime(left)}</div>
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={() => onChange(adjust(timer, -30, Date.now()))}>−30</button>
            <button type="button" className="btn" onClick={() => onChange(adjust(timer, 30, Date.now()))}>+30</button>
            <button type="button" className="btn ghost" onClick={() => onChange(null)}>{left === 0 ? 'Close' : 'Skip'}</button>
          </div>
        </div>
        <div className="progress"><div style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  );
}
