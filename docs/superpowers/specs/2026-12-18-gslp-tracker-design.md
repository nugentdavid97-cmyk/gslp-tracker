# GSLP Tracker — Design

A local-first Progressive Web App for logging a modified Phrak's GreySkull LP programme on one iPhone. It has no server, no login and no backend. All data lives in IndexedDB on the phone. The app is hosted as static files on Cloudflare Pages and installed to the Home Screen from Safari.

This document replaces the "Technical Requirements" section of the original ChatGPT handoff. The handoff's programme, progression, deload, accessory, plate-calculator, feature and design sections still apply, except where this document says otherwise.

## Decisions that change the original handoff

| Handoff said | Decided | Why |
|---|---|---|
| Docker Compose, SQLite, user auth | Static PWA + IndexedDB, no auth | One user on one phone; works with no gym signal; no server to run |
| Database backup/restore | JSON export/import file (save to Files / iCloud Drive) | Data lives only on the phone |
| "Next scheduled workout" | Next slot in a 6-slot rotation, regardless of date | A missed Wednesday must not skip that workout |
| Progression modes as global switch | Modes are **presets** that fill in per-exercise increment + sessions-per-increase; the engine only reads per-exercise values | Satisfies both "modes" and "configure increments per exercise" |
| Rest timer alerts | Timestamp-based countdown, screen kept awake (Wake Lock), sound when visible | iOS web apps cannot fire local notifications or vibrate in the background |
| Recent PRs on dashboard, charts, e1RM, volume, bodyweight | Moved to **v2** | Ship a usable logger first; history is recorded from day one |

## Programme

Four workout templates and a six-slot rotation:

| Template | Exercises |
|---|---|
| A1 | Bench, Barbell row, Squat, Incline DB curl, Cable pushdown |
| B1 | OHP, Lat pulldown, Deadlift, Hammer curl, Overhead cable extension |
| A2 | OHP, Lat pulldown, Squat, Incline DB curl, Cable pushdown |
| B2 | Bench, Barbell row, Deadlift, Hammer curl, Overhead cable extension |

Rotation: `A1, B1, A1, A2, B2, A2` (week 1 Mon/Wed/Fri, then week 2 Mon/Wed/Fri). Slot 0–2 = week 1, 3–5 = week 2. The next slot is `(last finished session's slot + 1) mod 6`. With no finished sessions it is slot 0.

Prescriptions:
- Main lifts (bench, ohp, row, pulldown, squat): 3 sets × 5, last set AMRAP.
- Deadlift: 1 set × 5, AMRAP.
- Accessories: 2 sets × 10–12. The weight is recorded **per dumbbell** for dumbbell exercises.

## Progression engine (the core)

A pure TypeScript module with no React, Dexie or DOM imports. It is deterministic: the same inputs always give the same outputs.

**Current weights are never stored.** They are always derived by replaying history:

```
deriveState(settings, sessions, overrides) -> { state, decisions }
```

- Inputs are the settings (starting weights, equipment, per-exercise rules, deload %), every **finished** session and every manual override.
- Events are ordered by timestamp (session `startedAt`, override `at`), with ties broken by id.
- Editing or deleting a past session therefore recalculates everything after it automatically. Overrides keep their place in the timeline and still apply.
- In-progress sessions are ignored.

### Outcome of a main-lift exercise in a session
- Every set has `reps: number | null` (`null` = not performed).
- All sets null → **skipped**: weight and streak unchanged.
- Any performed set with reps < 5 → **fail**: deload.
- All sets performed with reps ≥ 5 → **success**.
- Otherwise (some sets not performed, none failed) → **incomplete**: unchanged. This covers abandoned workouts.

### Main-lift rules
- Progression is based on the **weight actually logged** in that session, which may be a manual in-session override.
- Success: `streak += 1`. If `streak >= sessionsPerIncrease`, then `weight = ceilToLoadable(logged + incrementKg)` and `streak = 0`. Otherwise the next weight is the logged weight.
- Fail: `weight = floorToLoadable(logged × (1 − deloadPct))`, clamped to at least the lightest loadable weight, and `streak = 0`. Example: 60 → 54 → **52.5** with 2.5 kg steps.
- Manual override: weight is set to the override and `streak = 0`.
- Weights that can't be loaded are never prescribed. Increases round **up** to a loadable weight; deloads round **down**.

### Accessory rules (double progression)
- If both sets are performed with reps ≥ 12, the next weight is the next loadable weight strictly above the logged weight (the smallest available increment). Otherwise it stays the same.
- Accessories never deload.

### Presets
- **Standard** (default): bench/OHP/row +2.5 kg every 2 successes; squat/deadlift +2.5 kg every success; pulldown +1 stack step every 2 successes.
- **Microloading**: only available when the barbell plate inventory has a plate under 1.25 kg. Bench/OHP/row go up by `2 × smallest plate` (1 kg with 0.5 kg plates, 1.25 kg with 0.625 kg plates) every success. The other exercises are as in Standard.
- Deload percentage defaults to 10 % and is configurable.

### Arithmetic
All weight maths inside the engine uses **integer grams** to avoid floating-point drift. The public API takes and returns kilograms.

## Equipment

- `barbell`: bar weight plus plate inventory (kg, pairs). Default bar 20 kg; default plates 25, 20, 15, 10, 5, 2.5, 1.25 kg with 2 pairs each.
- `fixed`: an explicit list of available weights, for machine stacks and dumbbells (per dumbbell). Defaults: pulldown stack 5–120 kg in 5 kg steps, cable stack 2.5–50 kg in 2.5 kg steps, dumbbells 2–50 kg in 2 kg steps. All are editable.

**Plate calculator:** finds the per-side plate set with the fewest plates that hits the target exactly, preferring heavier plates on ties. For example, 52.5 kg is 15 + 1.25 per side. If the target can't be loaded it says so and offers the nearest loadable weight below it. The barbell is drawn as a visual.

## Data (IndexedDB via Dexie)

- `settings` (single row), `sessions`, `overrides`; `bodyweight` is added in v2.
- A session stores its template, rotation slot, timestamps, status (`in_progress` / `finished`) and per-exercise logs (weight and sets). It is saved on every change, so a workout can be resumed after the app is closed.
- Schema changes use Dexie version upgrades, so data survives app updates. The app calls `navigator.storage.persist()` on first run.
- Export format: `{ app: "gslp-tracker", schemaVersion, exportedAt, settings, sessions, overrides }`. Import is validated (zod) **before** anything is written and replaces all data in one transaction. A file that fails validation changes nothing.

## Screens (v1)

- **Dashboard:** next workout (template, week, day), "Start" / "Resume", sessions completed, current working weight per exercise, exercises due to increase on their next success, and a backup reminder when the last export was 10 or more sessions ago.
- **Workout:** one card per exercise showing weight, plates and last time's performance. Tap a set to mark it done at target reps. The AMRAP set has a stepper that starts at 5. Each completed set starts the rest timer. Weight can be overridden by tapping it. Buttons to finish or discard.
- **History:** a list of sessions; open one to edit reps and weights, or delete it.
- **Settings:** starting weights, presets, per-exercise increment and sessions-per-increase, equipment, rest times, deload %, accessories on/off, manual weight override, export/import.
- **Plates:** a standalone plate calculator.

Rest defaults: squat/deadlift 240 s, bench/OHP/row/pulldown 150 s, accessories 90 s. The timer has ±30 s buttons.

Visual style: dark theme, large touch targets (≥ 48 px), and minimal text during a workout.

## v2 (separate plan)

Exercise progression charts, e1RM trend (Epley: `w × (1 + reps/30)`, or `w` when reps = 1), heaviest weight, rep PRs, recent PRs on the dashboard, a deload history view (from `decisions`), total volume, bodyweight log and CSV export.

## Stack

Vite + React + TypeScript (strict), HashRouter (static hosting, no 404 rewrites), Dexie, zod, vite-plugin-pwa, Vitest + Testing Library + fake-indexeddb, plain CSS with custom properties. Hosted on Cloudflare Pages (works with a private repo).
