import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { monthGrid } from '../../engine';
import { fmtDay } from '../format';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A month of days: a dot for workouts, a small dot for weigh-ins. Tapping a workout day opens that workout. */
export default function Calendar({ workouts, weighIns, today }: {
  /** Day → id of the latest finished workout that day. */
  workouts: Map<string, string>; weighIns: Set<string>; today: string;
}) {
  const navigate = useNavigate();
  const [ty, tm] = today.split('-').map(Number);
  const [shown, setShown] = useState({ y: ty, m: tm - 1 });
  const atNow = shown.y === ty && shown.m === tm - 1;
  const move = (by: number) => setShown(({ y, m }) => ({ y: y + Math.floor((m + by) / 12), m: (((m + by) % 12) + 12) % 12 }));

  return (
    <section className="card calendar" aria-label="Calendar">
      <div className="row between">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
        <h3>{MONTHS[shown.m]} {shown.y}</h3>
        <button type="button" className="icon-btn" aria-label="Next month" disabled={atNow} onClick={() => move(1)}>›</button>
      </div>
      <div className="cal-grid" aria-hidden="true">{WEEKDAYS.map((d, i) => <span key={i} className="cal-head muted small">{d}</span>)}</div>
      {monthGrid(shown.y, shown.m).map((week, i) => (
        <div key={i} className="cal-grid">
          {week.map((day, j) => {
            if (!day) return <span key={j} />;
            const id = workouts.get(day);
            const marks = [id && 'workout', weighIns.has(day) && 'weigh-in'].filter(Boolean).join(', ');
            const label = marks ? `${fmtDay(day)}: ${marks}` : fmtDay(day);
            const inner = (
              <>
                <span className="cal-num" aria-hidden={id ? undefined : true}>{Number(day.slice(8))}</span>
                {!id && <span className="visually-hidden">{label}</span>}
                <span className="cal-dots" aria-hidden="true">
                  {id && <span className="dot workout" />}
                  {weighIns.has(day) && <span className="dot weigh" />}
                </span>
              </>
            );
            const cls = `cal-day${day === today ? ' today' : ''}`;
            const current = day === today ? ('date' as const) : undefined;
            return id
              ? <button key={j} type="button" className={cls} aria-label={label} aria-current={current} onClick={() => navigate(`/history/${id}`)}>{inner}</button>
              : <span key={j} className={cls} aria-current={current}>{inner}</span>;
          })}
        </div>
      ))}
    </section>
  );
}
