import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { newPhotoCount, PHOTO_BACKUP_EVERY } from '../../data/backup';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { db } from '../../data/db';
import { startSession } from '../../data/repo';
import { appTitle, EXERCISE_IDS, EXERCISES, isGslp, prescribe, slotInfo, TEMPLATES, upcomingIncreases, workoutDate } from '../../engine';
import LogWeight from '../components/LogWeight';
import OwnPlanHero from '../components/OwnPlanHero';
import AdaptiveCard from '../components/AdaptiveCard';
import TodayCard from '../components/TodayCard';
import { fmtDate, fmtKg, newId } from '../format';
import { useAppData } from '../useAppData';

const DAY_NAMES = { Mon: 'Monday', Wed: 'Wednesday', Fri: 'Friday' } as const;
const BACKUP_EVERY = 10;

export default function Dashboard() {
  const { ready, settings, derived, sessions, meta, nextSlot, inProgress, targets, todayTotals, profile, weights, trendKg, today, plan } = useAppData();
  const newPhotos = useLiveQuery(() => newPhotoCount(db), []) ?? 0;
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  // Straight after Finish, Home says well done once (not again on a later visit).
  const location = useLocation();
  const [celebrate, setCelebrate] = useState(() => (location.state as { finished?: boolean } | null)?.finished === true);
  useEffect(() => { if (celebrate) navigate('.', { replace: true, state: null }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <main className="page" />;
  if (!settings || !derived) return <Navigate to="/setup" replace />;

  // An in-progress workout decides which card shows; otherwise the chosen plan does.
  const own = inProgress ? !isGslp(inProgress) : plan.mode === 'custom';
  const gslpInProgress = inProgress && isGslp(inProgress) ? inProgress : undefined;
  const slot = gslpInProgress ? gslpInProgress.slot : nextSlot;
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
      <h1>{appTitle(profile.name)}</h1>
      {!profile.name && (
        <Link to="/settings" className="banner" style={{ textDecoration: 'none' }}>Add your name in Settings → Profile</Link>
      )}

      {sinceBackup >= BACKUP_EVERY && (
        <Link to="/settings" className="banner" style={{ textDecoration: 'none' }}>
          {sinceBackup} workouts since your last backup — tap to back up in Settings.
        </Link>
      )}

      {newPhotos >= PHOTO_BACKUP_EVERY && (
        <div className="banner">
          {newPhotos} photos aren&apos;t in a backup. Export with <em>Include photos</em> ticked.{' '}
          <Link to="/settings">Back up photos</Link>
        </div>
      )}

      {celebrate && (
        <div className="celebrate" role="status" aria-label="Workout done">
          <span className="burst" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span>
          <strong>Workout logged. Nice work!</strong>
          <span className="muted small">{sessions.filter((s) => s.status === 'finished').length} workouts done so far.</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setCelebrate(false)}>×</button>
        </div>
      )}

      <TodayCard targets={targets} todayTotals={todayTotals} profile={profile} />
      <AdaptiveCard profile={profile} targets={targets} weights={weights} today={today} />
      <LogWeight weights={weights} trendKg={trendKg} today={today} unit={profile.bodyweightUnit} showPhotos={profile.showPhotos === true} />

      {own && <OwnPlanHero plan={plan} sessions={sessions} inProgress={inProgress && !isGslp(inProgress) ? inProgress : undefined} />}
      {!own && <section className="card hero">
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
      </section>}

      <div className="grid2">
        <div className="stat"><div className="label">Workouts completed</div><div className="value num">{finished.length}</div></div>
        <div className="stat"><div className="label">Last workout</div><div className="value">{last ? fmtDate(workoutDate(last)) : '—'}</div></div>
      </div>

      {!own && upcoming.length > 0 && (
        <>
          <h2>Goes up next success</h2>
          <div className="row wrap">
            {upcoming.map((u) => (
              <span key={u.exerciseId} className="chip up">{EXERCISES[u.exerciseId].name} → {fmtKg(u.nextKg)}</span>
            ))}
          </div>
        </>
      )}

      {!own && <h2>Working weights</h2>}
      {!own && <section className="card">
        {EXERCISE_IDS.filter((id) => settings.exercises[id].enabled).map((id) => (
          <div key={id} className="row between">
            <span>{EXERCISES[id].name}</span>
            <span className="num" style={{ fontWeight: 700 }}>
              {fmtKg(derived.state[id].workingKg)} kg{EXERCISES[id].perDumbbell && <span className="muted small"> each</span>}
            </span>
          </div>
        ))}
      </section>}

      <Link className="btn" to="/plates">Plate calculator</Link>
    </main>
  );
}
