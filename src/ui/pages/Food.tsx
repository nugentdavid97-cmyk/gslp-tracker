import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../data/db';
import { copyDay, copyMeal, deleteDiaryEntry, putDiaryEntry, putSavedMeal } from '../../data/repo';
import { dayTotals, MEALS, rescaleEntry, type DiaryEntry, type Meal } from '../../engine';
import AddFood, { type ExtraTab } from '../components/AddFood';
import Sheet from '../components/Sheet';
import TextField, { parseNum } from '../components/TextField';
import { Meter } from '../components/TodayCard';
import { fmtDay, fmtInt, fmtKg, newId, shiftDate } from '../format';
import { useAppData } from '../useAppData';
import { useOnce } from '../useOnce';

const amountText = (e: DiaryEntry) =>
  e.amount.grams !== undefined ? `${fmtKg(e.amount.grams)} g` : e.amount.servings === 1 ? '1 serving' : `${fmtKg(e.amount.servings ?? 0)} servings`;

export default function Food({ extraTabs = [] }: { extraTabs?: ExtraTab[] }) {
  const { ready, targets, today } = useAppData();
  const [date, setDate] = useState(today);
  // If the app was left open past midnight and you were looking at "today", follow the new day.
  const shownToday = useRef(today);
  useEffect(() => {
    const before = shownToday.current;
    if (before === today) return;
    shownToday.current = today;
    setDate((d) => (d === before ? today : d));
  }, [today]);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [editing, setEditing] = useState<DiaryEntry | null>(null);
  const [options, setOptions] = useState<Meal | null>(null);
  const entries = useLiveQuery(
    async () => (await db.diary.where('date').equals(date).toArray()).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    [date],
  );
  // Which meals the day before has, for the one-tap "same as yesterday".
  const before = shiftDate(date, -1);
  const yMeals = useLiveQuery(async () => new Set((await db.diary.where('date').equals(before).toArray()).map((e) => e.meal)), [before]);
  // Blocks a double tap, then frees up again so the next meal can be copied.
  const copyLock = useRef(false);
  const [copying, setCopying] = useState(false);
  const once = (fn: () => Promise<void>) => async () => {
    if (copyLock.current) return;
    copyLock.current = true;
    setCopying(true);
    try { await fn(); } finally { copyLock.current = false; setCopying(false); }
  };
  const stamp = () => new Date().toISOString();

  if (!ready || !entries) return <main className="page" />;
  const totals = dayTotals(entries);
  const left = targets ? targets.calories - totals.kcal : null;

  return (
    <main className="page">
      <div className="row between date-bar">
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>‹</button>
        <h1 style={{ margin: 0 }}>{date === today ? 'Today' : fmtDay(date)}</h1>
        <button type="button" className="icon-btn" aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>›</button>
      </div>
      {date !== today && <button type="button" className="btn small-btn" onClick={() => setDate(today)}>Today</button>}

      <section className="card">
        {targets && left !== null ? (
          <>
            <div className="grid3">
              <div><div className="muted small">Eaten</div><div className="num strong">{fmtInt(totals.kcal)}</div></div>
              <div><div className="muted small">Target</div><div className="num strong">{fmtInt(targets.calories)}</div></div>
              <div role="group" aria-label="Calories left">
                <div className="muted small">{left < 0 ? 'Over' : 'Left'}</div>
                <div className={`num strong${left < 0 ? ' warn' : ''}`}>{fmtInt(Math.abs(left))}</div>
              </div>
            </div>
            <Meter value={totals.kcal} max={targets.calories} label="Calories" />
            <div className="row between small" style={{ marginTop: 10 }}>
              <span>Protein</span><span className="num">{fmtKg(totals.protein)} / {targets.protein} g</span>
            </div>
            <Meter value={totals.protein} max={targets.protein} label="Protein" />
          </>
        ) : (
          <>
            <div className="num strong">{fmtInt(totals.kcal)} kcal · {fmtKg(totals.protein)} g protein</div>
            <Link to="/settings" className="muted small">Set up your profile and log your weight to get targets →</Link>
          </>
        )}
      </section>

      {entries.length === 0 && yMeals && yMeals.size > 0 && (
        <button type="button" className="btn copy-day" disabled={copying} onClick={once(() => copyDay(db, before, date, newId, stamp()))}>
          Copy all of yesterday
        </button>
      )}

      {MEALS.map((m) => {
        const items = entries.filter((e) => e.meal === m.id);
        const t = totals.byMeal[m.id];
        return (
          <section key={m.id} className="card meal" aria-labelledby={`meal-${m.id}`}>
            <div className="row between">
              <h2 id={`meal-${m.id}`} style={{ margin: 0 }}>{m.label}</h2>
              <div className="row" style={{ gap: 4 }}>
                {items.length > 0 && <span className="muted small num">{t.kcal} kcal · {fmtKg(t.protein)} g</span>}
                <button type="button" className="icon-btn" aria-label={`${m.label} options`} onClick={() => setOptions(m.id)}>⋯</button>
              </div>
            </div>
            {items.map((e) => (
              <button key={e.id} type="button" className="entry" onClick={() => setEditing(e)}>
                <span className="entry-main"><span className="food-name">{e.name}</span><span className="muted small">{amountText(e)}</span></span>
                <span className="entry-nums num"><span>{e.kcal} kcal</span><span className="muted small">{fmtKg(e.protein)} g protein</span></span>
              </button>
            ))}
            <button type="button" className="btn add-btn" aria-label={`Add food to ${m.label}`} onClick={() => setAdding(m.id)}>+ Add food</button>
            {items.length === 0 && yMeals?.has(m.id) && (
              <button type="button" className="btn link-btn" disabled={copying}
                onClick={once(() => copyMeal(db, before, m.id, date, newId, stamp(), { onlyIfEmpty: true }))}>
                Copy yesterday&apos;s {m.label.toLowerCase()}
              </button>
            )}
          </section>
        );
      })}

      {adding && <AddFood date={date} meal={adding} onClose={() => setAdding(null)} extraTabs={extraTabs} />}
      {editing && <EditEntry entry={editing} onClose={() => setEditing(null)} />}
      {options && <MealOptions date={date} meal={options} items={entries.filter((e) => e.meal === options)} onClose={() => setOptions(null)} />}
    </main>
  );
}

function EditEntry({ entry, onClose }: { entry: DiaryEntry; onClose: () => void }) {
  const byGrams = entry.amount.grams !== undefined;
  const [text, setText] = useState(String(byGrams ? entry.amount.grams : entry.amount.servings ?? 1));
  const n = parseNum(text);
  const next = n ? rescaleEntry(entry, byGrams ? { grams: n } : { servings: n }) : entry;
  return (
    <Sheet title={`Edit ${entry.name}`} onClose={onClose}>
      <div className="stack">
        <TextField label={byGrams ? 'Amount (g)' : 'Servings'} type="number" value={text} onChange={setText} autoFocus />
        <div role="status" className="num" style={{ fontWeight: 700 }}>{next.kcal} kcal · {fmtKg(next.protein)} g protein</div>
        <div className="row">
          <button type="button" className="btn danger" onClick={async () => { await deleteDiaryEntry(db, entry.id); onClose(); }}>Delete</button>
          <button type="button" className="btn primary" disabled={!n} onClick={async () => { await putDiaryEntry(db, next); onClose(); }}>Save</button>
        </div>
      </div>
    </Sheet>
  );
}

function MealOptions({ date, meal, items, onClose }: { date: string; meal: Meal; items: DiaryEntry[]; onClose: () => void }) {
  const label = MEALS.find((m) => m.id === meal)!.label;
  const [name, setName] = useState('');
  const [to, setTo] = useState(shiftDate(date, 1));
  const [confirm, setConfirm] = useState(false);
  const [busy, once] = useOnce();
  const now = () => new Date().toISOString();

  if (!items.length) {
    return <Sheet title={label} onClose={onClose}><p className="muted">Add something to {label.toLowerCase()} first.</p></Sheet>;
  }
  return (
    <Sheet title={label} onClose={onClose}>
      <div className="stack">
        <h4>Save as a meal</h4>
        <TextField label="Meal name" value={name} onChange={setName} placeholder={`e.g. Usual ${label.toLowerCase()}`} />
        <button type="button" className="btn" disabled={!name.trim() || busy} onClick={once(async () => {
          await putSavedMeal(db, { id: newId(), name: name.trim(), items: items.map(({ id: _i, date: _d, meal: _m, createdAt: _c, ...rest }) => rest) });
          onClose();
        })}>Save meal</button>

        <h4>Copy</h4>
        <TextField label="Copy to" type="date" value={to} onChange={setTo} />
        <button type="button" className="btn" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(to) || busy} onClick={once(async () => { await copyMeal(db, date, meal, to, newId, now()); onClose(); })}>Copy</button>

        <h4>Clear</h4>
        {confirm
          ? <button type="button" className="btn danger" disabled={busy} onClick={once(async () => { await Promise.all(items.map((e) => deleteDiaryEntry(db, e.id))); onClose(); })}>Tap again to clear</button>
          : <button type="button" className="btn" onClick={() => setConfirm(true)}>Clear {label}</button>}
      </div>
    </Sheet>
  );
}
