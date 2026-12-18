# Progress Charts, PRs and Branding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Progress tab (weight chart, e1RM chart, PRs per lift) and rebrand the app as "David's Lifts" with a red accent.

**Architecture:** A new pure engine module (`src/engine/records.ts`) derives chart series and records from finished sessions plus `deriveState` decisions. A hand-drawn SVG `LineChart` renders the series. A new `Progress` page combines them. Branding is centralised in `src/ui/brand.ts` and theme CSS variables.

**Tech Stack:** As v1 (React, TypeScript, Dexie, Vitest). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-18-progress-and-branding-design.md`

## Global Constraints

- No new runtime dependencies; charts are plain SVG.
- `src/engine/**` stays pure (the existing purity test must keep passing).
- Only `status === 'finished'` sessions and sets with `reps ≥ 1` count towards charts and records.
- Colours: accent `#ef4444` (with `--accent-ink: #ffffff`), up `#4ade80`, warn/deload `#f59e0b`.
- `APP_NAME = "David's Lifts"`.

## Review Focus

1. **Lifts with fewer than 2 data points.** These show the empty state, never a broken chart or a divide-by-zero. Pinned in Task 2 (a flat series, a single point) and Task 3.
2. **All points at the same weight.** The y-axis still gets a non-zero range. Pinned in Task 2.
3. **Unfinished workouts and skipped sets.** They must not create fake PRs. Pinned in Task 1.
4. **Text readable on the red accent.** Text on red buttons and completed sets must stay readable, and failed sets must not look like completed ones. Checked visually in Task 4.
5. **Lifts that never appear.** A lift that was disabled or never logged shows the empty state. Pinned in Task 3.

---

### Task 1: Records engine

**Files:** Create `src/engine/records.ts`, export it from `src/engine/index.ts`. Test `src/engine/records.test.ts`.

**Interfaces:**
- Consumes: `Session`, `ExerciseId` and `Decision` (from progression).
- Produces:
  ```ts
  export function epley(kg: number, reps: number): number;
  export interface WeightPoint { at: string; kg: number; deload: boolean }
  export interface E1rmPoint { at: string; kg: number; setKg: number; reps: number }
  export interface Records {
    heaviest: { kg: number; at: string } | null;
    bestE1rm: E1rmPoint | null;
    repsByWeight: { kg: number; reps: number; at: string }[];
  }
  export function weightHistory(sessions: Session[], decisions: Decision[], id: ExerciseId): WeightPoint[];
  export function e1rmHistory(sessions: Session[], id: ExerciseId): E1rmPoint[];
  export function records(sessions: Session[], id: ExerciseId): Records;
  ```

- [ ] **Step 1:** Write failing tests:
  - `epley(100,1)=100`, `epley(100,5)=116.7`, `epley(100,0)=0`.
  - `weightHistory` is ordered by date, ignores in-progress sessions and sessions whose sets are all null, and flags a deload from the decisions.
  - `e1rmHistory` uses each session's best set.
  - `records`: the heaviest weight is taken only from sets with reps ≥ 1; ties go to the earliest date; `repsByWeight` keeps the best reps per weight, sorted heaviest first; a lift with no sets gives `{ heaviest: null, bestE1rm: null, repsByWeight: [] }`.
- [ ] **Step 2:** Run `npx vitest run src/engine/records.test.ts`. Expect FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run`. Expect all to PASS, including the purity test.
- [ ] **Step 5:** Commit: `feat(engine): PR and chart series`.

### Task 2: LineChart component

**Files:** Create `src/ui/components/LineChart.tsx`. Test `src/ui/components/LineChart.test.tsx`.

**Interfaces:**
- Produces:
  - `niceTicks(min: number, max: number, count?: number): number[]`. Round tick values (steps of 1/2/2.5/5 × 10ⁿ) that cover [min, max]. When min = max, it widens the range so there are at least 2 ticks.
  - `<LineChart points={{ x: number /*ms*/; y: number; marker?: boolean }[]} unit="kg" label="…" />`. With fewer than 2 points it renders the text "Log a couple of workouts to see your progress".

- [ ] **Step 1:** Write failing tests:
  - `niceTicks(52.5, 80)` gives ascending round values covering both ends.
  - `niceTicks(60, 60)` gives at least 2 values with min < 60 < max, or equal at the ends.
  - Render with 1 point and the empty text appears.
  - Render with 3 points: one `<path>` is drawn, the last value is labelled ("62.5 kg"), and a marker point carries `data-marker="true"`.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement. Use the dataviz skill for the styling.
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): SVG line chart`.

### Task 3: Progress page and tab

**Files:** Create `src/ui/pages/Progress.tsx`. Modify `src/ui/App.tsx` (route `/progress`) and `src/ui/NavBar.tsx` (5 tabs: Home, Progress, History, Plates, Settings). Test `src/ui/pages/Progress.test.tsx`.

**Interfaces:**
- Consumes: `useAppData`, `weightHistory`, `e1rmHistory`, `records`, `EXERCISES`, `LineChart`.

- [ ] **Step 1:** Write failing tests, seeding 3 finished sessions with bench at 60, 62.5 and 65, the last with a 7-rep AMRAP:
  - The Progress heading appears and the bench chip is selected.
  - "Heaviest" shows 65 kg.
  - "Best e1RM" shows "65 × 7".
  - Clicking the Squat chip shows the empty state.
  - Choosing Incline dumbbell curl hides the "Estimated 1RM" section.
  - The nav includes a Progress link.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` and `npm run build`. Expect PASS.
- [ ] **Step 5:** Commit: `feat(ui): progress tab with charts and PRs`.

### Task 4: David's Lifts branding

**Files:** Create `src/ui/brand.ts`. Modify `src/ui/pages/Dashboard.tsx` (the heading), `src/ui/theme.css` (colours), `index.html`, `vite.config.ts` (manifest), `scripts/make-icons.mjs` (red) and the regenerated `public/icons/*`. Test: extend `src/ui/pages/Dashboard.test.tsx`.

- [ ] **Step 1:** Write a failing test: the dashboard heading (level 1) reads "David's Lifts".
- [ ] **Step 2:** Run it. Expect FAIL.
- [ ] **Step 3:** Implement.
  - Theme variables: `--accent:#ef4444; --accent-ink:#ffffff; --up:#4ade80; --warn:#f59e0b`.
  - `.chip.up` uses `--up`. `.chip.down` and `.set.miss` use `--warn`.
  - The hero card gradient becomes red-tinted.
  - Regenerate the icons with `node scripts/make-icons.mjs`.
- [ ] **Step 4:** Run `npx vitest run` and `npm run build`. Expect PASS. Then look at a preview screenshot at phone size: Home, a workout with completed and failed sets, and Progress.
- [ ] **Step 5:** Commit: `feat: David's Lifts branding, red theme`.

### Task 5: Docs and deploy

- [ ] **Step 1:** In the README, rename the title and add a "Getting the new name and icon on an already-installed iPhone app" section (export → remove → re-add → import).
- [ ] **Step 2:** Run the full suite and the build. Fast-forward `main`. Push. Wait for the Actions run to succeed.
- [ ] **Step 3:** On the live URL, seed sample sessions with JavaScript, check that Progress draws, then clear the sample data.
- [ ] **Step 4:** Commit and push any doc fixes.
