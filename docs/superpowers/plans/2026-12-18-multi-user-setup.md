# Setup, Own Plans and Personalisation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can install the app. They go through a first-launch setup and pick the GSLP preset or their own freely-logged plan, along with a name, one of 6 colours and kg or stone.

**Architecture:**
- Pure engine modules hold the maths: `units.ts`, `library.ts`, `plan.ts` and `appTitle`. `deriveState`/`nextSlot` ignore custom sessions.
- `meta.plan` and the new profile fields are zod-validated, with backup `schemaVersion: 3`.
- `theme.ts` applies a CSS-variable accent, with a localStorage copy for first paint.
- A Setup route replaces first-run Settings.
- The Workout and Dashboard pages gain an own-plan mode.

**Spec:** `docs/superpowers/specs/2026-12-18-multi-user-setup-design.md`

## Global Constraints

- **Engine purity:** no React, Dexie, zod or UI code in `src/engine/**`.
- **GSLP behaviour is unchanged for existing data:**
  - Sessions without `kind` are GSLP.
  - `deriveState`/`nextSlot` must produce identical results whenever no custom sessions exist.
- **Contrast:**
  - Accent on #181a20 and on #22252d: at least 4.5:1.
  - `#0e0f12` ink on the accent: at least 4.5:1.
- **Storage:** kg everywhere; stone is display and input only.
- **Snapshots:** custom sessions store `workoutName`.

## Review Focus

1. **Existing installs:** no setup redirect, red stays, GSLP weights identical, v1 and v2 backups import with the default plan. Pinned in Tasks 2 and 4.
2. **Custom sessions leaking into GSLP progression or rotation.** Pinned in Task 1.
3. **Own-plan weight entry:**
   - Empty first-time weight blocks logging.
   - Bodyweight exercises allow 0.
   - The weight per set is stored.

   Pinned in Task 7.
4. **Stone rounding:** 13.96 lb carries into a stone, and round-trips are exact to 0.1 kg. Pinned in Task 1.
5. **Theme flash and persistence:** the colour is applied before React and survives a reload, an import and Settings changes. Pinned in Task 3.

### Task 1: Engine — units, title, library, plans
**Produces:**
- **Stone:** `kgToStLb`, `stLbToKg`, `fmtBodyweight(kg, unit)`.
- **Title:** `appTitle(name?)`.
- **Library:** `LIBRARY`, `LiftEquipment`, `liftName(id, plan)`, `liftEquipment(id, plan)`, `liftStep(eq, settings, currentKg, dir)`.
- **Plans:**
  - Types: `PlanConfig`, `CustomWorkout`, `PlanItem`, `CustomExercise`.
  - `defaultPlan()`, `nextCustomWorkout(plan, sessions)`, `lastLift(sessions, id)` → `{kg, reps, at} | null`.
- **Changes to existing types:**
  - `Session.kind?: 'custom'`, `workoutId?`, `workoutName?`.
  - `templateId` and `slot` become optional for custom sessions.
  - `SetLog.weightKg?`.
  - `deriveState`/`nextSlot` filter out custom sessions.

**Tests:** see the spec's Testing → Engine and Plans lists.

### Task 2: Data — plan, profile fields, backup v3
- `meta.plan` (`getPlan` returns the default when absent) and `savePlan(db, plan)`.
- Profile gains `name`, `theme` and `bodyweightUnit`.
- `completeSetup(db, {settings, plan, profile, weighIn})`, all in one transaction.
- Backup v3. v1 and v2 import with `defaultPlan()`.
- The session schema accepts custom sessions.

### Task 3: Theme + identity
- `src/ui/theme.ts` with `THEMES`, `applyTheme` and `storedThemeId`.
- An inline script in `index.html`.
- Contrast test.
- Manifest, title, icon and `APP_NAME` "Lifts".
- `.chip` and button ink changes.

### Task 4: Setup flow
- `Setup.tsx`, with 6 steps, plus GSLP starting weights or the plan builder at step 5.
- Redirects to `/setup` when there are no settings.
- Restore from the welcome screen.

### Task 5: Personalisation in the app
- **Title:** Dashboard title and the "Add your name" card.
- **Settings → Profile:** name, unit and colour.
- **Stone display/input:** Log weight, Home and Progress (stats and chart ticks).

### Task 6: Plan builder in Settings
- **Settings → Plan:** switch between plan types (with confirmation) and the workout and item editor, reused by Setup.
- **Hidden in own-plan mode:** the GSLP-only sections.

### Task 7: Own-plan training
- **Dashboard:** hero, "last" lines and choosing a workout.
- **Workout screen:** custom mode, steps, add set and per-set weight.
- **History:** custom session titles.
- **Progress:** all logged lifts; e1RM for weight > 0.

### Task 8: Review, README, deploy, verify live
