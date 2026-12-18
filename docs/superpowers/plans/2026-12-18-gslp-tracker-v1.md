# GSLP Tracker v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local-first, installable iPhone PWA that runs the user's modified GSLP programme. It prescribes each workout, logs sets and works out the next weights from history.

**Architecture:** A pure, deterministic progression engine (`src/engine/`) derives all current weights by replaying finished sessions and overrides. It has no UI or storage imports. A thin Dexie data layer (`src/data/`) persists settings, sessions and overrides in IndexedDB and handles JSON backup. React screens (`src/ui/`) read live data, call the engine and write sessions back.

**Tech Stack:** Vite, React 18, TypeScript (strict), react-router-dom (HashRouter), Dexie + dexie-react-hooks, zod, vite-plugin-pwa, Vitest, @testing-library/react, jsdom, fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-18-gslp-tracker-design.md`. Read it first. It also points to the original handoff, whose programme and rule sections still apply.

## Global Constraints

- No server, no auth, no network calls at runtime. Everything works offline once installed.
- `src/engine/**` must not import React, Dexie, zod or anything from `src/data` or `src/ui`.
- Engine arithmetic uses integer grams internally; the public API uses kilograms (`number`).
- Weights the equipment can't produce are never prescribed: increases round **up** (`ceilToLoadable`), deloads round **down** (`floorToLoadable`).
- Deload default `0.10`; main-lift success threshold 5 reps on every set; accessory increase threshold 12 reps on both sets.
- Rotation: `['A1','B1','A1','A2','B2','A2']`.
- Rest defaults (seconds): squat/deadlift 240, bench/ohp/row/pulldown 150, accessories 90.
- Touch targets ≥ 48 px; dark theme only.
- Router: `HashRouter` (static hosting on Cloudflare Pages).
- Run all commands from the repo root. Tests: `npx vitest run`.

## Review Focus

1. **Floating-point drift.** For example, `47.5 × 0.9` or repeated `+1.25` steps landing on 62.49999. The user expects exact plate-loadable weights. Pinned in Task 2.
2. **Weights outside the equipment's range.** A deload below the empty bar, or an increase above the heaviest dumbbell or stack weight, should clamp to the nearest weight that can be loaded and never produce something that can't be. Pinned in Tasks 2 and 5.
3. **Editing an old session when a manual override comes after it.** The override must still win, and the edit must still change that session's own decision. Pinned in Task 5.
4. **The app closed or reloaded mid-workout.** The in-progress session resumes exactly where it was and never counts towards progression until it's finished. Pinned in Tasks 5 and 10.
5. **Importing a corrupt or wrong file.** It's rejected and the existing data is left untouched. Pinned in Task 6.

---

### Task 1: Project scaffold, engine types, gram helpers

**Files:**
- Create: Vite `react-ts` project in the repo root (scaffold into a temp folder and move the files up, because `docs/` already exists), `vitest.config.ts`
- Create: `src/engine/types.ts`, `src/engine/grams.ts`
- Test: `src/engine/grams.test.ts`

**Interfaces:**
- Produces, in `types.ts`:
  ```ts
  export type ExerciseId = 'bench'|'ohp'|'row'|'pulldown'|'squat'|'deadlift'
    |'inclineCurl'|'hammerCurl'|'pushdown'|'ohExtension';
  export type TemplateId = 'A1'|'B1'|'A2'|'B2';
  export type ExerciseKind = 'main'|'accessory';
  export type Equipment =
    | { kind: 'barbell'; barKg: number; plates: { kg: number; pairs: number }[] }
    | { kind: 'fixed'; weightsKg: number[] };
  export type EquipmentId = 'barbell'|'pulldownStack'|'cableStack'|'dumbbells';
  export interface ExerciseSettings {
    equipmentId: EquipmentId; startKg: number; incrementKg: number;
    sessionsPerIncrease: number; restSec: number; enabled: boolean;
  }
  export interface Settings {
    schemaVersion: 1; deloadPct: number;
    equipment: Record<EquipmentId, Equipment>;
    exercises: Record<ExerciseId, ExerciseSettings>;
  }
  export interface SetLog { targetReps: number; reps: number | null; amrap: boolean }
  export interface ExerciseLog { exerciseId: ExerciseId; weightKg: number; sets: SetLog[] }
  export interface Session {
    id: string; templateId: TemplateId; slot: number; // 0..5
    startedAt: string; finishedAt: string | null;     // ISO
    status: 'in_progress' | 'finished'; entries: ExerciseLog[];
  }
  export interface Override { id: string; exerciseId: ExerciseId; weightKg: number; at: string; note?: string }
  ```
- Produces, in `grams.ts`: `toG(kg: number): number` (`Math.round(kg*1000)`), `toKg(g: number): number`.

- [ ] **Step 1:** Scaffold with `npm create vite@latest`, `react-ts` template. Install `react-router-dom dexie dexie-react-hooks zod` and dev deps `vitest jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb vite-plugin-pwa`. Set `"strict": true`. Add `"test": "vitest run"` to the scripts. In `vitest.config.ts` use `environment: 'jsdom'` and `setupFiles: ['fake-indexeddb/auto', '@testing-library/jest-dom/vitest']`. Run `git init`.
- [ ] **Step 2: Write the failing test** `grams.test.ts`:
  ```ts
  expect(toG(52.5)).toBe(52500);
  expect(toG(0.1 + 0.2)).toBe(300);
  expect(toKg(toG(1.25) * 3)).toBe(3.75);
  ```
- [ ] **Step 3:** Run `npx vitest run src/engine/grams.test.ts`. Expect FAIL (module not found).
- [ ] **Step 4:** Implement `types.ts` and `grams.ts` as above.
- [ ] **Step 5:** Run `npx vitest run` and expect PASS. Also run `npm run build` and expect it to succeed.
- [ ] **Step 6:** Commit: `chore: scaffold app, engine types and gram helpers`.

### Task 2: Loadable weights

**Files:** Create `src/engine/weights.ts`. Test `src/engine/weights.test.ts`.

**Interfaces:**
- Consumes: `Equipment`, `toG`, `toKg`.
- Produces:
  - `loadableWeights(eq: Equipment): number[]` (ascending kg, unique). For a barbell, the bar plus 2 × every per-side sum you can build from the inventory (`pairs` = plates available per side).
  - `floorToLoadable(eq: Equipment, kg: number): number`: the largest loadable weight ≤ kg, or the lightest loadable weight if none is.
  - `ceilToLoadable(eq: Equipment, kg: number): number`: the smallest loadable weight ≥ kg, or the heaviest loadable weight if none is.
  - `nextAbove(eq: Equipment, kg: number): number`: the smallest loadable weight > kg, or `kg`'s floor if nothing is heavier.
  - `rangeKg(min: number, max: number, step: number): number[]`: inclusive, computed in grams.

- [ ] **Step 1: Write the failing tests.** Use `std = { kind:'barbell', barKg:20, plates:[25,20,15,10,5,2.5,1.25].map(kg=>({kg,pairs:2})) }`:
  ```ts
  test('deload example rounds down', () => expect(floorToLoadable(std, 60 * 0.9)).toBe(52.5));
  test('47.5 deload is exact', () => expect(floorToLoadable(std, 47.5 * 0.9)).toBe(42.5));
  test('never below bar', () => expect(floorToLoadable(std, 18)).toBe(20));
  test('increase rounds up', () => expect(ceilToLoadable(std, 61.25)).toBe(62.5));
  test('above inventory clamps', () => expect(ceilToLoadable({kind:'barbell',barKg:20,plates:[{kg:20,pairs:1}]}, 100)).toBe(60));
  test('fractional plates', () => expect(ceilToLoadable({...std, plates:[...std.plates,{kg:0.5,pairs:1}]}, 61)).toBe(61));
  test('repeated 1.25 steps stay exact', () => {
    const micro = {...std, plates:[...std.plates,{kg:0.625,pairs:1}]};
    let w = 50; for (let i=0;i<8;i++) w = ceilToLoadable(micro, w + 1.25);
    expect(w).toBe(60);
  });
  test('fixed: dumbbells', () => {
    const db = { kind:'fixed', weightsKg: rangeKg(2,50,2) } as const;
    expect(nextAbove(db, 12)).toBe(14); expect(nextAbove(db, 50)).toBe(50);
    expect(floorToLoadable(db, 13)).toBe(12);
  });
  test('rangeKg', () => expect(rangeKg(2.5,10,2.5)).toEqual([2.5,5,7.5,10]));
  ```
- [ ] **Step 2:** Run `npx vitest run src/engine/weights.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement. For barbells, build the set of per-side sums in grams with a bounded subset-sum (for each plate type, add 0…pairs copies), then map to `bar + 2×sum`. Memoise per equipment object with a `WeakMap`.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(engine): loadable weight rounding`.

### Task 3: Plate calculator

**Files:** Create `src/engine/plates.ts`. Test `src/engine/plates.test.ts`.

**Interfaces:**
- Consumes: `Equipment` (barbell variant), `floorToLoadable`.
- Produces: `platesPerSide(eq: Extract<Equipment,{kind:'barbell'}>, targetKg: number): { achievable: boolean; perSideKg: number[]; nearestBelowKg: number }`. `perSideKg` is sorted descending and is empty when the target can't be loaded. `nearestBelowKg` equals `targetKg` when it can.

- [ ] **Step 1: Write the failing tests** (`std` as in Task 2):
  ```ts
  expect(platesPerSide(std, 52.5)).toEqual({ achievable:true, perSideKg:[15,1.25], nearestBelowKg:52.5 });
  expect(platesPerSide(std, 140).perSideKg).toEqual([25,25,10]);   // fewest plates
  expect(platesPerSide(std, 20).perSideKg).toEqual([]);
  expect(platesPerSide(std, 21)).toEqual({ achievable:false, perSideKg:[], nearestBelowKg:20 });
  const tiny = { kind:'barbell', barKg:20, plates:[{kg:20,pairs:1},{kg:10,pairs:1}] } as const;
  expect(platesPerSide(tiny, 100)).toMatchObject({ achievable:false, nearestBelowKg:80 });
  ```
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement with a DP over per-side grams that minimises plate count. On ties, prefer the combination whose descending list is heavier when compared element by element.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(engine): plate calculator`.

### Task 4: Programme, defaults and presets

**Files:** Create `src/engine/programme.ts`. Test `src/engine/programme.test.ts`.

**Interfaces:**
- Consumes: types, `rangeKg`.
- Produces:
  - `EXERCISES: Record<ExerciseId, { name: string; kind: ExerciseKind; sets: number; targetReps: number; lastSetAmrap: boolean; perDumbbell: boolean }>`. Main lifts: 3×5 with AMRAP last. Deadlift: 1×5 AMRAP. Accessories: 2×10, no AMRAP; `perDumbbell` true for both curls.
  - `TEMPLATES: Record<TemplateId, ExerciseId[]>` (the table in the spec), `ROTATION: TemplateId[]`.
  - `slotInfo(slot: number): { templateId: TemplateId; week: 1|2; day: 'Mon'|'Wed'|'Fri' }`.
  - `nextSlot(sessions: Session[]): number`. Uses only finished sessions: the slot of the one with the latest `startedAt`, plus 1, mod 6. Returns 0 when there are none.
  - `defaultSettings(): Settings`. Equipment defaults come from the spec. `startKg` is 20 for barbell lifts and the lightest weight in the list for the others. Rest times come from Global Constraints. Applies the standard preset.
  - `microIncrementKg(eq: Equipment): number | null`. Returns `2 × smallest plate` if that's under 2.5, otherwise `null`.
  - `applyPreset(s: Settings, preset: 'standard'|'micro'): Settings`. Returns a new object. Throws `Error('Microloading needs plates under 1.25 kg')` when `microIncrementKg` is null.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  expect(ROTATION).toEqual(['A1','B1','A1','A2','B2','A2']);
  expect(slotInfo(4)).toEqual({ templateId:'B2', week:2, day:'Wed' });
  expect(TEMPLATES.B2).toEqual(['bench','row','deadlift','hammerCurl','ohExtension']);
  expect(nextSlot([])).toBe(0);
  expect(nextSlot([fin('a',5,'2026-01-01')])).toBe(0);
  expect(nextSlot([fin('a',1,'2026-01-01'), inProgress('b',2,'2026-01-03')])).toBe(2);
  const s = defaultSettings();
  expect(s.exercises.bench).toMatchObject({ incrementKg:2.5, sessionsPerIncrease:2 });
  expect(s.exercises.squat).toMatchObject({ incrementKg:2.5, sessionsPerIncrease:1, restSec:240 });
  expect(s.exercises.pulldown).toMatchObject({ incrementKg:5, sessionsPerIncrease:2 });
  expect(() => applyPreset(s,'micro')).toThrow('Microloading needs plates under 1.25 kg');
  const withHalf = { ...s, equipment:{ ...s.equipment, barbell:{ ...s.equipment.barbell,
    plates:[...(s.equipment.barbell as any).plates, {kg:0.5,pairs:1}] } } };
  expect(applyPreset(withHalf,'micro').exercises.ohp).toMatchObject({ incrementKg:1, sessionsPerIncrease:1 });
  expect(applyPreset(withHalf,'micro').exercises.squat.incrementKg).toBe(2.5);
  ```
  (`fin` and `inProgress` are small helpers in the test file that build `Session`s.)
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(engine): programme, defaults, presets`.

### Task 5: Progression engine

**Files:** Create `src/engine/progression.ts` and `src/engine/index.ts` (re-exports the public engine API). Test `src/engine/progression.test.ts`.

**Interfaces:**
- Consumes: everything from Tasks 1–4.
- Produces:
  ```ts
  export type Outcome = 'success'|'fail'|'incomplete'|'skipped';
  export interface ExerciseState { workingKg: number; streak: number }
  export interface Decision {
    at: string; sessionId: string | null; exerciseId: ExerciseId;
    change: 'increase'|'hold'|'deload'|'override'; outcome: Outcome | null;
    beforeKg: number; afterKg: number;
  }
  export function classify(log: ExerciseLog): Outcome;
  export function deriveState(s: Settings, sessions: Session[], overrides: Override[]):
    { state: Record<ExerciseId, ExerciseState>; decisions: Decision[] };
  export function upcomingIncreases(s: Settings, state: Record<ExerciseId, ExerciseState>):
    { exerciseId: ExerciseId; nextKg: number }[];   // main lifts where streak === sessionsPerIncrease - 1, enabled only
  export function prescribe(s: Settings, state: Record<ExerciseId, ExerciseState>, slot: number,
    now: string, id: string): Session;              // status 'in_progress', reps all null, disabled exercises omitted
  export function lastPerformance(sessions: Session[], exerciseId: ExerciseId,
    excludeSessionId?: string): ExerciseLog | null; // latest finished session containing it
  ```
- Rules: see "Progression engine" in the spec. `classify` for an accessory returns `success` only when every set has reps ≥ 12, `skipped` when all are null, and `incomplete` otherwise (an accessory never `fail`s). Events are sorted by (`startedAt` for sessions / `at` for overrides, then id). Only finished sessions are replayed. A main-lift `fail` records `change:'deload'`; a success that reaches the streak records `'increase'`; everything else records `'hold'`.

- [ ] **Step 1: Write the failing tests.** Use `s = defaultSettings()` with `startKg` set for bench 60, squat 100 and row 50, and a helper `sess(id, date, entries)` that builds a finished session:
  ```ts
  test('bench standard needs two successes', ...)   // 60 ok → 60 streak1; 60 ok → 62.5 streak0
  test('squat increases every success', ...)        // 100 ok → 102.5
  test('fail deloads 10% rounded down', ...)        // bench 60 [5,5,4] → 52.5, streak 0, decision 'deload'
  test('deload never below bar', ...)               // bench 20 fail → 20
  test('skipped exercise holds', ...)               // bench all null → 60, streak unchanged
  test('abandoned partway holds, no deload', ...)   // bench [5,null,null] → 60
  test('exercises progress independently', ...)     // bench fail, row success in same session: bench 52.5, row unchanged at streak1
  test('progression uses logged weight', ...)       // prescribed 60 but logged 55 success x2 → 57.5
  test('accessory double progression', ...)         // inclineCurl 12kg [12,11] → 12; [12,12] → 14
  test('accessory at heaviest dumbbell holds', ...) // 50kg [12,12] → 50
  test('pulldown stack', ...)                       // pulldown 40 ok,ok → 45; fail at 45 → 40 (45*0.9=40.5 floor)
  test('in-progress sessions are ignored', ...)
  test('override sets weight and resets streak', ...)
  test('editing an earlier session recomputes, later override still wins', () => {
    // s1 Jan1 bench 60 ok; override Jan2 bench 70; s2 Jan3 bench 70 [5,5,5]
    // then s1 edited to [5,5,3]: decisions for s1 show deload 60→52.5,
    // final bench === { workingKg: 70, streak: 1 } in both runs
  });
  test('microloading ohp +1 each success', ...)     // with 0.5 plates + micro preset: 40 ok → 41
  test('upcomingIncreases', ...)                    // bench streak1 → [{exerciseId:'bench', nextKg:62.5}, ...squat etc]
  test('prescribe builds slot template', ...)       // slot 1 → B1 entries ohp,pulldown,deadlift,hammerCurl,ohExtension; deadlift 1 set amrap; ohp 3 sets, last amrap
  test('prescribe omits disabled accessories', ...)
  test('lastPerformance returns latest finished log', ...)
  ```
  Each `...` is a full test whose expected values are the ones in its comment.
- [ ] **Step 2:** Run `npx vitest run src/engine/progression.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement. Initial state: `workingKg = floorToLoadable(eq, startKg)`, `streak = 0`.
- [ ] **Step 4:** Run `npx vitest run`. Expect all to PASS.
- [ ] **Step 5:** Add a test that `src/engine` has no forbidden imports: read each file with `fs` and assert none contains `from 'react'`, `from 'dexie'`, `../data` or `../ui`.
- [ ] **Step 6:** Commit: `feat(engine): deterministic progression with deloads and overrides`.

### Task 6: Data layer and backup

**Files:** Create `src/data/db.ts`, `src/data/repo.ts`, `src/data/backup.ts`. Test `src/data/data.test.ts`.

**Interfaces:**
- Consumes: engine types, `defaultSettings`.
- Produces:
  - `class GslpDb extends Dexie` with tables `meta: Table<{ id: 'meta'; settings: Settings; lastExportAt: string|null; finishedAtLastExport: number }, string>`, `sessions: Table<Session, string>`, `overrides: Table<Override, string>`. `version(1).stores({ meta:'id', sessions:'id, startedAt, status', overrides:'id, at' })`. Exports a `db` singleton plus `createDb(name: string)` for tests.
  - `repo.ts`: `getMeta(db)`, `saveSettings(db, s: Settings)`, `putSession(db, s: Session)`, `deleteSession(db, id)`, `getInProgress(db): Promise<Session|undefined>`, `addOverride(db, o: Override)`, `requestPersistence(): Promise<boolean>` (wraps `navigator.storage?.persist?.()`).
  - `backup.ts`: `BackupSchema` (zod) for `{ app:'gslp-tracker'; schemaVersion:1; exportedAt; settings; sessions; overrides }`; `exportData(db): Promise<string>` (pretty JSON; also stamps `lastExportAt` and `finishedAtLastExport`); `importData(db, text: string): Promise<void>`. That validates first and then, in a single `db.transaction('rw', …)`, clears and writes. On bad input it throws `BackupError` with a readable message.

- [ ] **Step 1: Write the failing tests** (fake-indexeddb, with a fresh `createDb(crypto.randomUUID())` for each test):
  ```ts
  test('session round-trip and in-progress lookup', ...)
  test('export then import into empty db restores everything', ...)  // deep-equal sessions/overrides/settings
  test('invalid JSON is rejected and data untouched', async () => {
    await putSession(db, s1);
    await expect(importData(db, '{not json')).rejects.toThrow(BackupError);
    expect(await db.sessions.count()).toBe(1);
  });
  test('wrong shape is rejected and data untouched', ...)   // { app:'other' }
  test('export stamps lastExportAt', ...)
  ```
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(data): dexie storage and validated backup`.

### Task 7: App shell, theme, PWA, state hook

**Files:** Create `src/ui/App.tsx`, `src/ui/NavBar.tsx`, `src/ui/useAppData.ts`, `src/ui/theme.css`, and `public/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon-180.png` (a simple barbell glyph on a dark background, generated by a script or drawn as SVG and exported). Modify `src/main.tsx`, `vite.config.ts`, `index.html`. Test `src/ui/App.test.tsx`.

**Interfaces:**
- Consumes: `db`, repo functions, `deriveState`, `nextSlot`.
- Produces: `useAppData(): { ready: boolean; settings: Settings|null; sessions: Session[]; overrides: Override[]; derived: ReturnType<typeof deriveState>|null; nextSlot: number; inProgress: Session|undefined; meta }`. Built with `useLiveQuery`; `derived` is memoised on the inputs. Routes: `/` Dashboard, `/workout` Workout, `/history` History, `/history/:id` SessionEdit, `/settings` Settings, `/plates` Plates. Each starts as a placeholder heading. The bottom nav has 4 tabs (Home, History, Plates, Settings). It's hidden on `/workout`.

- [ ] **Step 1: Write the failing test:** render `<App/>` and assert the "Home" nav link is visible. Click "Settings" and assert the heading "Settings".
- [ ] **Step 2:** Run the test. Expect FAIL.
- [ ] **Step 3:** Implement. `theme.css` uses custom properties (`--bg #0e0f12`, `--surface #181a20`, `--text #f2f3f5`, `--muted #8a8f98`, `--accent #4ade80`, `--danger #f87171`), system font stack, min-height 48 px for buttons, and `env(safe-area-inset-*)` padding. In `index.html` add `viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`, the apple-touch-icon and `theme-color`. Configure `VitePWA({ registerType:'autoUpdate', manifest:{ name:'GSLP Tracker', short_name:'GSLP', display:'standalone', background_color:'#0e0f12', theme_color:'#0e0f12', start_url:'./', icons:[192,512] }, workbox:{ globPatterns:['**/*.{js,css,html,png,svg}'] } })`. In `main.tsx` call `requestPersistence()` once.
- [ ] **Step 4:** Run the tests and expect PASS. Run `npm run build` and confirm `dist/manifest.webmanifest` and `dist/sw.js` exist.
- [ ] **Step 5:** Commit: `feat(ui): app shell, dark theme, PWA manifest and service worker`.

### Task 8: Settings, first run, plate calculator page

**Files:** Create `src/ui/pages/Settings.tsx`, `src/ui/pages/Plates.tsx`, `src/ui/components/Barbell.tsx`, `src/ui/components/Stepper.tsx`. Test `src/ui/pages/Settings.test.tsx`, `src/ui/pages/Plates.test.tsx`.

**Interfaces:**
- Consumes: `useAppData`, `saveSettings`, `addOverride`, `applyPreset`, `microIncrementKg`, `platesPerSide`, `exportData`, `importData`.
- Produces: `<Barbell perSideKg={number[]} />`, an SVG of the bar with colour-coded plates and heights that scale with weight (reused by Workout). `<Stepper value step min max onChange />`, with − / + buttons of at least 48 px.
- Settings sections: **Starting weights** (shown open on first run, when `meta` doesn't exist yet; saving creates it from `defaultSettings()`), **Progression** (Standard/Microloading segmented control, disabled with an explanation when `microIncrementKg` is null; per-exercise increment and sessions-per-increase), **Equipment** (bar weight, plate list with pair counts, editable fixed-weight lists entered as min/max/step), **Rest timers**, **Deload %**, **Accessories** on/off toggles, **Set working weight now** (exercise + weight, then `addOverride`), and **Backup** (Export downloads `gslp-backup-YYYY-MM-DD.json` via a Blob link; Import uses a file input, shows `BackupError.message` on failure and asks for confirmation before replacing).

- [ ] **Step 1: Write the failing tests:** (a) on an empty db, Settings shows "Starting weights", and saving bench 60 persists `exercises.bench.startKg === 60`; (b) the Microloading option is disabled with default plates; (c) Plates page: typing 52.5 shows "15" and "1.25" per side; typing 21 shows "Can't load 21 kg — nearest 20 kg".
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): settings, first-run setup, plate calculator`.

### Task 9: Dashboard

**Files:** Create `src/ui/pages/Dashboard.tsx`. Test `src/ui/pages/Dashboard.test.tsx`.

**Interfaces:**
- Consumes: `useAppData`, `slotInfo`, `upcomingIncreases`, `prescribe`, `putSession`.
- Behaviour: with no settings, show a card linking to Settings ("Set your starting weights"). Otherwise show a hero card ("Week 1 · Wednesday — B1", the exercise list with working weights) and a big **Start workout** button (it `prescribe`s, `putSession`s and navigates to `/workout`), or **Resume workout** when `inProgress` exists. Below that: finished-session count, a working-weights grid and "Goes up next success" chips from `upcomingIncreases`. Show a backup banner when `finished − finishedAtLastExport ≥ 10`.

- [ ] **Step 1: Write the failing tests:** (a) after seeding settings with no sessions, the page shows "Week 1 · Monday" and "A1"; (b) clicking Start creates one `in_progress` session for slot 0; (c) with an in-progress session the button reads "Resume workout"; (d) with 10 finished sessions and no export the backup banner shows.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): dashboard`.

### Task 10: Active workout and rest timer

**Files:** Create `src/ui/timer.ts`, `src/ui/pages/Workout.tsx`, `src/ui/components/ExerciseCard.tsx`, `src/ui/components/RestTimer.tsx`, `src/ui/useWakeLock.ts`. Test `src/ui/timer.test.ts`, `src/ui/pages/Workout.test.tsx`.

**Interfaces:**
- Consumes: `useAppData`, `putSession`, `deleteSession`, `lastPerformance`, `platesPerSide`, `EXERCISES`, `<Barbell>`, `<Stepper>`.
- Produces, in `timer.ts` (pure): `interface Timer { endsAtMs: number; totalSec: number }`, `startTimer(nowMs, sec): Timer`, `remainingSec(t: Timer, nowMs): number` (ceil, never negative), `adjust(t: Timer, deltaSec: number, nowMs: number): Timer` (never ends before `nowMs`). The active timer is kept in `localStorage['gslp.timer']` so it survives a reload.
- Behaviour:
  - One `ExerciseCard` per entry shows the name, the weight (tap it to edit with a Stepper; the step is the equipment's smallest step; this writes `entry.weightKg`), the plates line plus `<Barbell>` for barbell lifts, "per dumbbell" where it applies, and "Last time: 60 kg × 5, 5, 7".
  - Set buttons are large circles. Tapping a non-AMRAP set marks reps = target; tapping it again opens a Stepper to change it; long-press clears it to null. An AMRAP set opens a Stepper starting at 5.
  - Every change calls `putSession` immediately.
  - Marking a set starts the rest timer with that exercise's `restSec`. A fixed bottom bar shows the countdown with −30 / +30 / Skip. When it hits 0 and the page is visible, it plays a short Web Audio beep.
  - `useWakeLock(active)` requests `navigator.wakeLock` while the workout screen is mounted and re-requests it on `visibilitychange`.
  - **Finish** sets `status:'finished'` and `finishedAt`, then goes to `/` (the dashboard re-derives automatically). **Discard** asks for confirmation, then deletes.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  // timer.test.ts
  expect(remainingSec(startTimer(0,150), 1_000)).toBe(149);
  expect(remainingSec(startTimer(0,150), 200_000)).toBe(0);
  expect(adjust(startTimer(0,150), -300, 10_000).endsAtMs).toBe(10_000);
  ```
  Workout.test.tsx: (a) seed an in-progress A1 session; tapping bench set 1 persists `reps 5` and shows the timer "2:30"; (b) **resume:** unmount and remount and the reps are still shown, which pins Review Focus 4; (c) Finish marks the session finished, and with all sets at 5 for squat the dashboard shows squat at +2.5 kg; (d) editing bench weight to 55 persists `weightKg 55`.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): active workout, rest timer, wake lock`.

### Task 11: History and editing past sessions

**Files:** Create `src/ui/pages/History.tsx`, `src/ui/pages/SessionEdit.tsx`. Test `src/ui/pages/History.test.tsx`.

**Interfaces:**
- Consumes: `useAppData`, `putSession`, `deleteSession`, `ExerciseCard` (with an `editable` prop; no timer in edit mode), `derived.decisions`.
- Behaviour: History lists finished sessions, newest first: date, template, top-set summary per main lift and a coloured tag per decision (↑ increase, ↓ deload). SessionEdit reuses the cards with Save and Delete (Delete asks for confirmation). Because state is derived, saving is enough; nothing else needs recalculating.

- [ ] **Step 1: Write the failing test:** seed two finished sessions (bench 60 success, then 60 success → 62.5). Open the **second** session, change set 3 to 4 reps, save, and assert the dashboard's bench working weight is now 52.5 and the History list shows a deload tag on that session. (Editing the first one wouldn't work as a test: the second session's logged 60 kg would still drive the result.)
- [ ] **Step 2:** Run the test. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): history and session editing`.

### Task 12: README, deployment, device check

**Files:** Create `README.md`, `public/_headers`.

- [ ] **Step 1:** Write `public/_headers` so `/sw.js` and `/index.html` are served with `Cache-Control: no-cache`. This makes updates arrive.
- [ ] **Step 2:** Write the README. Cover: what it is; local development (`npm install`, `npm run dev`, `npm test`); deploying to Cloudflare Pages (connect the repo, build command `npm run build`, output `dist`, and how a private repo works); installing on iPhone (open the URL in Safari → Share → Add to Home Screen); updating (push to main, then reopen the app twice); **backups** (Export after each week, save to iCloud Drive; deleting the Home Screen app deletes the data); restoring; and the iOS limits (no background timer alerts, keep the screen on).
- [ ] **Step 3:** Run `npx vitest run` and `npm run build`. Both must pass. Run `npx vite preview --host`, open it in Chrome DevTools at iPhone size, then check: Lighthouse PWA "installable", that the app works offline after a reload, and a full workout flow.
- [ ] **Step 4:** Commit: `docs: README and deployment notes`.

---

## v2 (separate plan, later)

Progression charts per exercise, e1RM trend (Epley), heaviest weight and rep PRs, recent PRs on the dashboard, a deload history view from `decisions`, total volume, bodyweight log, CSV export.
