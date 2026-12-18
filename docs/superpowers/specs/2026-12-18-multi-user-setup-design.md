# Lifts — setup for anyone, own plans, personal name and colour

This builds on the earlier specs, which all still apply unless this one changes them.

## Agreed with David

- Anyone can use the app **on their own phone**, from the same address. Each person's data stays on their phone; there are no accounts.
- A new person gets a **setup flow** on first launch.
- The shared Home Screen name is **"Lifts"**. Inside the app, the title is **"<Name>'s Lifts"**.
- **6 preset accent colours** on the dark theme.
- **Bodyweight can be in kg or stone & lb.** Lifting stays in kg, and height stays in ft/in.
- **Not everyone runs the same plan.** David's plan becomes the **GSLP preset**, which keeps its automatic progression. Anyone can instead choose **My own plan**: saved workouts they log freely, with no automatic progression. Weights start from last time and are raised by hand during the workout.
- Everything ships **in one update**.

## Colours

Each colour is an accent with dark button text (`--accent-ink: #0e0f12`).

**Why dark text.** White text on red is 3.8:1, below the 4.5:1 minimum, and the same is true for every accent here. That includes David's current red buttons, which change to dark text.

| Id | Name | Accent |
|---|---|---|
| red | Red | `#f25c5c` (default; David's existing installs keep red) |
| orange | Orange | `#f97316` |
| green | Green | `#22c55e` |
| teal | Teal | `#14b8a6` |
| blue | Blue | `#4f8ff7` |
| purple | Purple | `#b06ef8` |

**Contrast rules, checked by a unit test:**
- Accent on `--surface` (#181a20) and on `--surface-2` (#22252d): at least 4.5:1, because the accent is also used for text.
- Ink on accent: at least 4.5:1.

If a listed value fails, it gets lightened until it passes, and the test pins the final value.

**Other colours stay fixed whatever the accent:**
- `--up` (green) for increases.
- `--warn` (amber) for failed sets and deloads. These are always paired with a ▲ or label, so the Orange accent doesn't make them depend on colour alone.

**How the colour is applied:**
- `src/ui/theme.ts`: `THEMES`, `applyTheme(id)`, which sets `--accent` and `--accent-ink` on `<html>` and updates `<meta name="theme-color">`, and `loadThemeId()`.
- **Stored in two places:**
  - `meta.profile.theme`, the source of truth, included in backups.
  - A copy in `localStorage['lifts-theme']`.
- **Start-up:** a tiny inline script in `index.html` applies the stored copy before the first paint, so there's no flash of red.
- **Changing it:** after any change or import, the app re-applies the colour from the profile.

## Profile additions

`Profile` gains these optional fields:
- `name` (trimmed, 1–30 characters).
- `theme` (one of the ids above).
- `bodyweightUnit` (`'kg' | 'st'`, default `'kg'`).

Each is validated by zod. Backups carry them inside `profile`, and older backups without them still import.

## Stone & lb (engine, pure: `src/engine/units.ts`)

- `KG_PER_LB = 0.45359237` and 14 lb in a stone.
- `kgToStLb(kg)` returns `{ st, lb }`, with lb to 1 decimal place. If the lb rounds to 14.0, it carries into the stone.
- `stLbToKg(st, lb)` returns kg to 0.01, so the stone and pounds typed (to 0.1 lb) show again exactly.
- `fmtBodyweight(kg, unit)` gives `"140.2 kg"` or `"22 st 1.1 lb"`.
- Storage and all maths stay in kg (the `weights` store, targets). Only input and display change.
- Where stone appears:
  - **Log weight sheet:** two fields, *Stone* and *Pounds* (0 ≤ lb < 14).
  - **Home card** and the **Progress Bodyweight** stats.
  - **Chart:** ticks are formatted `22 st 4`, and the tooltip shows the full `st lb`.
  - **Setup step 3.**

## Setup flow (`src/ui/pages/Setup.tsx`)

**When it shows:** there are no settings yet (`ready && !settings`). Home, and any other route, redirect to `#/setup`. Existing installs never see it.

**Steps** (Back and Next, with a progress bar showing "Step n of 6"; Next is disabled until the step is valid):

1. **Welcome.**
   - Text: "Let's set up your app. It takes about a minute. Everything stays on this phone."
   - Buttons: *Get started*, and *Restore from a backup*. Restoring uses the existing import and then goes to Home.
2. **About you:** Name (required), Sex, Date of birth, Height (ft, in).
3. **Bodyweight:** a kg / st & lb toggle, then the current weight (20–400 kg equivalent).
4. **Goal:**
   - Activity level, with hints.
   - Weekly loss: 0 (maintain), 0.25, 0.5, 0.75 or 1 kg, defaulting to 0.5.
   - A live targets readout, with the "not medical advice" line.
5. **Your plan:** a choice between two cards. Next requires a choice.
   - **GSLP preset** ("The app picks your weights and adds weight when you succeed"). Then a starting-weights sub-step:
     - The main lifts and enabled accessories, using `defaultSettings()` start values.
     - The tip: "Not sure? Start light — the app adds weight every time you succeed."
     - A note that the bar, plates and equipment can be changed in Settings.
   - **My own plan** ("Your workouts, your weights — you decide when to go up"). Then the plan builder (below). Next requires at least one workout with a name and at least one exercise.
6. **Colour:** 6 swatch buttons with names (aria-pressed). Tapping one applies it straight away as a preview.
   - *Finish* saves, in one transaction:
     1. The settings (always `defaultSettings()` with any starting weights entered, so equipment exists for both plan kinds).
     2. The plan (mode, workouts, own exercises).
     3. The profile, including name, theme and unit.
     4. Today's weigh-in.
   - Then it applies the colour and goes to Home.

Nothing is saved before *Finish*, except a restore. Leaving the flow halfway therefore starts it again next launch.

## Plans

### Data (engine types; zod-validated; stored in `meta.plan`; included in backups)

```ts
type LiftId = string; // a library id (e.g. 'bench', 'frontSquat') or 'c-<uuid>' for your own
type LiftEquipment = 'barbell' | 'dumbbells' | 'machine' | 'bodyweight';
interface CustomExercise { id: LiftId; name: string; equipment: LiftEquipment }
interface PlanItem { exerciseId: LiftId; sets: number; reps: number; restSec: number } // sets 1–10, reps 1–50, rest 0–600
interface CustomWorkout { id: string; name: string; items: PlanItem[] }
interface PlanConfig { mode: 'gslp' | 'custom'; workouts: CustomWorkout[]; exercises: CustomExercise[] }
```

- **Default** `{ mode: 'gslp', workouts: [], exercises: [] }`. Existing installs and older backups get it.
- **Sessions:**
  - A session gains an optional `kind: 'custom'` plus `workoutId` and `workoutName`. The name is a snapshot, so renaming a workout never rewrites history. Sessions without `kind` are GSLP sessions, as now.
  - Custom sessions have no `templateId` or `slot`.
  - `ExerciseLog.exerciseId` widens to `LiftId`. Custom sets have `amrap: false`.
- **The GSLP engine only ever reads GSLP sessions:** `deriveState` and `nextSlot` filter out `kind: 'custom'`. Switching plans therefore never alters GSLP weights, and switching back to the preset resumes where it left off.
- **Backups:** `schemaVersion: 3` adds `plan`. Versions 1 and 2 still import, with the default plan.

### Exercise library (`src/engine/library.ts`)

- **David's 10 exercises,** with their existing ids, names and equipment:
  - Barbell: bench, ohp, row, squat, deadlift.
  - Machine: pulldown, pushdown, ohExtension.
  - Dumbbells: inclineCurl, hammerCurl.
- **22 extras:**
  - Barbell: Front squat, Romanian deadlift, Incline bench press, Hip thrust, Barbell curl.
  - Dumbbells: Dumbbell bench press, Dumbbell shoulder press, Dumbbell row, Lateral raise, Bicep curl, Lunges, Skull crusher.
  - Machine: Leg press, Leg curl, Leg extension, Seated cable row, Face pull, Calf raise.
  - Bodyweight: Pull-up, Chin-up, Dip, Push-up.
- **Your own exercises** are added with a name and equipment type.
- `liftName(id, plan)` and `liftEquipment(id, plan)` resolve any id. An unknown id shows as "Removed exercise".

### Weight steps for own-plan exercises (`liftStep(equipment, settings)`)

| Equipment | Step | Notes |
|---|---|---|
| Barbell | 2 × the smallest plate pair | e.g. 2.5 kg; the plate helper shows |
| Dumbbells | moves through the dumbbell list in Settings → Equipment | |
| Machine | 2.5 kg | |
| Bodyweight | 2.5 kg | as **added** weight; 0 means bodyweight only |

The weight can always be typed directly instead.

### Plan builder (Settings → Plan, and setup step 5)

- **Plan type:** GSLP preset / My own plan. Switching asks for confirmation and says history is kept.
- **Workouts:**
  - Add a workout (name); rename it; move it up or down; delete it (with confirmation; past sessions are kept).
  - Inside a workout: add an exercise from a searchable list (library plus your own, grouped by equipment), or "Create exercise" (name plus equipment).
  - Each item has **Sets**, **Reps** and **Rest (s)**, defaulting to 3 × 8 and 120 s for barbell and 90 s otherwise. Items can be reordered and removed.
- **When the plan is your own,** Settings hides the GSLP-only sections (Starting weights, Progression, Rest timers, Accessories, Set working weight now). Equipment stays, because it drives the weight steps and the plate helper.

### Training on your own plan

- **Home:**
  - The next workout is the one after the last finished own-plan session, in plan order; the first workout if there is none.
  - The hero shows its name and exercises, each with **"last: 60 kg × 8"** or "new".
  - A *Choose workout* menu picks any other workout.
  - *Start workout* creates the session.
- **Workout screen** (same page, own-plan mode):
  - Each exercise card shows the weight, prefilled from **the most recent finished session with that exercise, of either plan type**. The first time, the weight is empty, and the sets can't be logged until a weight is entered (bodyweight exercises start at 0 added).
  - **− / +** buttons move by `liftStep`, and the weight can also be typed. Changing the weight mid-workout applies to sets not yet logged. Each logged set stores its weight.
  - Set buttons show the target reps. A tap marks the target reps as done; tapping again lets you change the number of reps.
  - *+ Add set* adds a set. There's no AMRAP and no deload message.
  - The rest timer uses the item's rest time. The plate helper appears for barbell exercises.
  - *Finish* works as now.

  Per-set weights: `SetLog` gains an optional `weightKg` used by custom sessions. The entry's `weightKg` is the heaviest set logged, which is what Progress and "last time" use.
- **History and Progress:**
  - Both work for every exercise in any session. History titles own-plan sessions with the workout name.
  - **Progress chips:** Bodyweight, then every exercise with at least one logged set (current plan first). A GSLP user sees the same list as now.
  - Estimated 1RM shows for any exercise with weight > 0. Deload markers appear only for GSLP.

## Personalised title

- `appTitle(profile)` returns `"<Name>'s Lifts"`, always adding "'s", for example "Chris's Lifts", or `"Lifts"` with no name.
- It's used for the Dashboard h1 and for `document.title`.
- **For an existing install with settings but no name,** Home shows a one-line card, "Add your name in Settings → Profile". Tapping it goes to Settings.

## Settings → Profile & targets

Adds **Name**, **Bodyweight unit** (kg / st & lb) and **Colour** (the same swatches). Saving applies the colour.

## Shared identity

- **Manifest:** `name`/`short_name` "Lifts", description "Barbell linear progression log with food and bodyweight tracking".
- **`index.html`:** title and `apple-mobile-web-app-title` "Lifts".
- **Icon** (`scripts/make-icons.mjs`): a light grey barbell (#e5e7eb) on the dark background.
- **README:** retitled "Lifts", with a "Sharing with someone else" section: send them the link, they Add to Home Screen, and their data stays on their phone.
- `APP_NAME` becomes "Lifts".

## Testing

- **Engine:**
  - `kgToStLb` / `stLbToKg` round-trip across 40–200 kg.
  - The 13.96 lb carry.
  - `fmtBodyweight` in both units.
  - `appTitle` with a name, with a name ending in "s", and with no name.
- **Theme:**
  - Every theme passes the contrast rules (WCAG formula in the test).
  - `applyTheme` sets the CSS variables, the meta tag and localStorage.
  - The `index.html` inline script applies a stored theme.
- **Plans:**
  - The library resolves names and equipment for library and own ids.
  - `liftStep` for each equipment type.
  - Next own-plan workout rotation.
  - "Last weight" across both plan types.
  - `deriveState` ignores custom sessions; switching back to GSLP resumes the same weights.
  - The plan builder: add, rename, reorder and delete workouts and items, and create an exercise.
  - An own-plan workout run: prefilled weight, + steps, add set, finish; then Progress shows the exercise.
  - Backup v3 round-trips the plan and custom sessions; v1 and v2 import with the default plan.
- **Setup:**
  - A full run creates the settings, the profile (name, theme, unit), and today's weigh-in in kg when entered in stone.
  - The own-plan path can't finish without a workout that has an exercise, and saves the plan.
  - Back keeps entered values.
  - Next is disabled while invalid.
  - Restore from the welcome screen goes straight to Home.
  - A fresh install redirects to `/setup`; an existing install never does.
- **Profile:**
  - Name, unit and colour save.
  - Changing the colour applies it.
  - Home shows "Sam's Lifts".
  - Log weight in stone stores the right kg.
  - Backups round-trip the new fields; old backups import.
- **Manual (David):**
  - Open the link in a Safari private tab and run through setup.
  - Check that his own installed app looks the same apart from dark button text, with a prompt to add his name.
