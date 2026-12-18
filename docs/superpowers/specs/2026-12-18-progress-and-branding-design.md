# David's Lifts — Progress charts, PRs and personal branding

This builds on `2026-12-18-gslp-tracker-design.md`. Everything there still applies unless this document changes it.

## Agreed with David

- The app is renamed **"David's Lifts"**, built into the app itself (manifest, browser title, Home Screen label and Home heading). The repo is public, so the name will be visible there. David accepted that.
- **Red** accent colour.
- A **Progress** screen with three things for each lift: a working-weight chart, an estimated one-rep-max chart, and a list of personal records.
- **Not included:** a "recent PRs" card on Home, bodyweight tracking, volume and CSV export.

## Records and chart data (engine, pure and unit tested)

New module `src/engine/records.ts`. Like the rest of the engine, it has no UI or storage imports.

Inputs are the session list and the `decisions` from `deriveState`. Only **finished** sessions count. A set counts only if `reps ≥ 1`.

- `epley(kg, reps)`: `reps = 1` returns `kg`, otherwise `kg × (1 + reps / 30)`, rounded to 0.1 kg; `reps < 1` returns 0.
- `weightHistory(sessions, decisions, exerciseId)`: one point per finished session that logged at least one set of the exercise, `{ at, kg, deload }`. `kg` is the logged weight. `deload` is true when that session's decision for the exercise was `deload`. Ordered by `startedAt`.
- `e1rmHistory(sessions, exerciseId)`: one point per such session, `{ at, kg, setKg, reps }`, using the best set by Epley.
- `records(sessions, exerciseId)`:
  - `heaviest`: `{ kg, at }`. The heaviest weight with any counted set; earliest date wins ties.
  - `bestE1rm`: `{ kg, at, setKg, reps }`. Earliest date wins ties.
  - `repsByWeight`: for each distinct weight, the most reps in a single set and the date it was first achieved. Sorted heaviest first.
  - With no counted sets, each field is `null` or an empty list.

## Progress screen

- A new tab, giving **Home · Progress · History · Plates · Settings**.
- **Lift picker:** a horizontally scrolling row of chips with the 6 main lifts first, then the 4 accessories. Default: bench.
- **Weight chart:** a line over time. Deload points use the amber marker. The latest value is labelled.
- **e1RM chart:** main lifts only (bench, OHP, row, pulldown, squat, deadlift).
- **PR cards:**
  - Heaviest weight, with its date.
  - Best e1RM, with the set, e.g. "100 × 8", and its date. Main lifts only.
  - For accessories, the heaviest weight is labelled "per dumbbell" where that applies.
- **"Most reps at each weight" table:** up to 8 rows, heaviest first. Main lifts only.
- **Empty state:** with fewer than 2 points, a chart shows "Log a couple of workouts to see your progress" instead.
- **Charts:**
  - Hand-drawn SVG, no chart library.
  - About 4 y-axis ticks at round numbers, with dates labelled at the first and last points.
  - They scale to the screen width and follow the dark theme.

## Personal branding

- A `src/ui/brand.ts` constant, `APP_NAME = "David's Lifts"`, used as:
  - the Home heading (it replaces "GSLP");
  - the `<title>` and `apple-mobile-web-app-title`;
  - the manifest `name` and `short_name`.
- Theme colours:
  - **Accent:** red `#ef4444`, with white text on it.
  - **Increases** ("goes up next success" chips, ↑ tags): stay green `#4ade80`.
  - **Failed sets and deloads** (failed set circle, ↓ tags, deload chart markers): amber `#f59e0b`, so they can't be confused with completed sets.
  - **Destructive buttons** (Discard, Delete): stay red outline.
- **Icon:** the existing generator, redrawn as a red barbell on the dark background.
- **Already-installed app:** iOS keeps the old Home Screen name and icon. The README and the hand-over note explain how to get the new ones without losing data:
  1. Export a backup.
  2. Remove the icon.
  3. Add the app again from Safari.
  4. Import the backup.

## Testing

- `records.test.ts`:
  - Epley values: (100, 1) → 100; (100, 5) → 116.7; (100, 0) → 0.
  - Skipped sets and unfinished sessions are ignored.
  - Deload flag taken from the decisions.
  - Ties go to the earliest date.
  - `repsByWeight` takes the best reps for each weight and is sorted heaviest first.
  - Accessories are handled.
- UI tests:
  - The Progress tab renders for a seeded history.
  - Switching lifts changes the PR values.
  - The empty state appears with fewer than 2 sessions.
  - The e1RM section is hidden for accessories.
- Branding test: the Home heading reads "David's Lifts".
- **Verify on the live site:**
  - Open the deployed build in a browser.
  - Seed it with sample workouts and check the charts draw.
  - Clear the sample data afterwards.
