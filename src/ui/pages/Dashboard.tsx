import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { startSession } from '../../data/repo';
import { EXERCISE_IDS, EXERCISES, prescribe, slotInfo, TEMPLATES, upcomingIncreases } from '../../engine';
import { APP_NAME } from '../brand';
import LogWeight from '../components/LogWeight';
import TodayCard from '../components/TodayCard';
import { fmtDate, fmtKg, newId } from '../format';
import { useAppData } from '../useAppData';

const DAY_NAMES = { Mon: 'Monday', Wed: 'Wednesday', Fri: 'Friday' } as const;
const BACKUP_EVERY = 10;

export default function Dashboard() {
  const { ready, settings, derived, sessions, meta, nextSlot, inProgress, targets, todayTotals, profile, weights, trendKg, today } = useAppData();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  if (!ready) return <main className="page" />;
  if (!settings || !derived) {
    return (
      <main className="page">
        <h1>{APP_NAME}</h1>
        <section className="card hero">
          <h3>Let&apos;s get set up</h3>
          <p className="muted">Tell the app what you lift now and it will handle the rest.</p>
          <Link className="btn primary big" to="/settings">Set your starting weights</Link>
        </section>
      </main>
    );
  }

  const slot = inProgress ? inProgress.slot : nextSlot;
  const info = slotInfo(slot);
  const lifts = TEMPLATES[info.templateId].filter((id) => settings.exercises[id].enabled);
  const finished = sessions.filter((s) => s.status === 'finished');
  const last = finished.at(-1);
  const sinceBackup = finished.length - (meta?.finishedAtLastExport ?? 0);
  const upcoming = upcomingIncreases(settings, derived.state);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    await startSession(db, () => prescribe(settings, derived.state, nextSlot, new Date().toISOString(), newId()));
    navigate('/workout');
  };

  return (
    <main className="page">
      <h1>{APP_NAME}</h1>

      {sinceBackup >= BACKUP_EVERY && (
        <Link to="/settings" className="banner" style={{ textDecoration: 'none' }}>
          {sinceBackup} workouts since your last backup — tap to back up in Settings.
        </Link>
      )}

      <TodayCard targets={targets} todayTotals={todayTotals} profile={profile} />
      <LogWeight weights={weights} trendKg={trendKg} today={today} />

      <section className="card hero">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{inProgress ? 'In progress' : 'Next workout'}</h2>
          <span className="chip">{info.templateId}</span>
        </div>
        <h3 style={{ fontSize: 24 }}>Week {info.week} · {DAY_NAMES[info.day]}</h3>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {lifts.map((id) => (
            <li key={id} className="row between">
              <span>{EXERCISES[id].name}</span>
              <span className="num muted">{fmtKg(derived.state[id].workingKg)} kg</span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn primary big" onClick={start} disabled={starting}>{inProgress ? 'Resume workout' : 'Start workout'}</button>
      </section>

      <div className="grid2">
        <div className="stat"><div className="label">Workouts completed</div><div className="value num">{finished.length}</div></div>
        <div className="stat"><div className="label">Last workout</div><div className="value">{last ? fmtDate(last.startedAt) : '—'}</div></div>
      </div>

      {upcoming.length > 0 && (
        <>
          <h2>Goes up next success</h2>
          <div className="row wrap">
            {upcoming.map((u) => (
              <span key={u.exerciseId} className="chip up">{EXERCISES[u.exerciseId].name} → {fmtKg(u.nextKg)}</span>
            ))}
          </div>
        </>
      )}

      <h2>Working weights</h2>
      <section className="card">
        {EXERCISE_IDS.filter((id) => settings.exercises[id].enabled).map((id) => (
          <div key={id} className="row between">
            <span>{EXERCISES[id].name}</span>
            <span className="num" style={{ fontWeight: 700 }}>
              {fmtKg(derived.state[id].workingKg)} kg{EXERCISES[id].perDumbbell && <span className="muted small"> each</span>}
            </span>
          </div>
        ))}
      </section>

      <Link className="btn" to="/plates">Plate calculator</Link>
    </main>
  );
}
