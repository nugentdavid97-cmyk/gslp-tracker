import { Link } from 'react-router-dom';
import { fmtInt, fmtKg } from '../format';
import type { DayTotals, Profile, Targets } from '../../engine';
import { CountUp, Ring } from '../motion';

export default function TodayCard({ targets, todayTotals, profile }: { targets: Targets | null; todayTotals: DayTotals; profile: Profile }) {
  if (!targets) {
    const complete = profile.sex && profile.dob && profile.heightCm && profile.activity;
    return complete
      ? <section className="card"><p className="muted">Log your weight to see today&apos;s calorie target.</p></section>
      : <Link to="/settings" className="card link-card">Set up your profile to get calorie and protein targets →</Link>;
  }
  const left = targets.calories - todayTotals.kcal;
  const over = left < 0;
  return (
    <Link to="/food" className="card link-card today-card">
      <div className="today-grid">
        <Ring value={todayTotals.kcal} max={targets.calories} label="Calories">
          <div className={`today-left num${over ? ' over' : ''}`}><CountUp value={Math.abs(left)} format={fmtInt} /></div>
          <div className="muted small">{over ? 'kcal over' : 'kcal left'}</div>
        </Ring>
        <div className="today-side">
          <div>
            <div className="muted small">Eaten</div>
            <div className="small num strong-ish">{fmtInt(todayTotals.kcal)} of {fmtInt(targets.calories)} kcal</div>
          </div>
          <div>
            <div className="row between"><span className="muted small">Protein</span></div>
            <div className="small num strong-ish">{fmtKg(todayTotals.protein)} / {targets.protein} g protein</div>
            <Meter value={todayTotals.protein} max={targets.protein} label="Protein" />
          </div>
        </div>
      </div>
    </Link>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`meter${value > max ? ' over' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
