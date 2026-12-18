# Bodyweight and Nutrition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add daily bodyweight with a trend line, formula-based calorie and protein targets, a MyFitnessPal-style food diary, and barcode scan and search via Open Food Facts.

**Architecture:**
- Pure engine modules (`body.ts`, `nutrition.ts`) hold all the maths.
- A Dexie v2 schema adds `weights`, `foods`, `diary` and `savedMeals`, plus `meta.profile`.
- A small Open Food Facts client (`off.ts`) takes `fetch` as a parameter so tests never touch the network.
- New UI: a Food page with an Add-food sheet, a Scan view, Home cards, a Profile section in Settings and a Bodyweight view in Progress.

**Tech Stack:** As before, plus `barcode-detector` (ponyfill; its zxing wasm is self-hosted).

**Spec:** `docs/superpowers/specs/2026-12-18-bodyweight-and-nutrition-design.md`

## Global Constraints

- Engine purity: `src/engine/**` imports no React, Dexie, zod, data or UI code.
- Diary entries store a nutrition snapshot. Nothing may recompute a past entry from a food.
- Open Food Facts requests send only a barcode or search terms, plus `app_name=gslp-tracker`. Never a name or any other personal data.
- The wasm file is served from the app's own origin. No CDN at runtime.
- Dates are local `YYYY-MM-DD` strings, from `localDate(d = new Date())` in `src/ui/format.ts`.
- Reference case: male, 140 kg, 182.9 cm, 25 years old, lightly active, 0.5 kg/week → BMR 2423, maintenance 3332, calories 2780, protein 170.

## Review Focus

1. **Upgrading an existing phone from v1 to v2.** Every workout session, override and setting must survive the upgrade. Pinned in Task 2.
2. **Dates near midnight and across time zones.** Entries logged late at night belong to the local day. Pinned in Task 1 (`localDate`).
3. **Open Food Facts products with missing or odd nutriments.** kcal must come from kJ when needed, and products with no energy value must be skipped, never NaN. Pinned in Task 3.
4. **Camera never released.** Closing the scan sheet must stop the camera tracks. Pinned in Task 6.
5. **Old v1 backup files after the upgrade.** They must still import. Pinned in Task 2.

---

### Task 1: Engine — body and nutrition
**Files:** `src/engine/body.ts`, `src/engine/nutrition.ts` and their tests; `localDate` in `src/ui/format.ts`, with its test.

**Produces:**
- Body:
  - `trendSeries(w: {date:string;kg:number}[]): {date:string;kg:number;trendKg:number}[]`
  - `latestTrendKg(w): number|null`
- Profile and targets:
  - `type Sex = 'male'|'female'`
  - `type Activity = 'sedentary'|'light'|'moderate'|'very'`
  - `ACTIVITY: Record<Activity,{label:string;hint:string;factor:number}>`
  - `interface Profile { sex?: Sex; dob?: string; heightCm?: number; activity?: Activity; rateKgPerWeek: number; proteinPerKg: number }`
  - `defaultProfile(): Profile`
  - `ageOn(dob, today): number`
  - `bmr({sex,kg,cm,age}): number`
  - `targets(p: Profile, trendKg: number|null, today: string): {bmr:number;maintenance:number;calories:number;protein:number}|null`
- Foods and diary:
  - `type Meal = 'breakfast'|'lunch'|'dinner'|'snacks'`
  - `MEALS: {id:Meal;label:string}[]`
  - `interface Food`, `interface Amount`, `interface DiaryEntry` and `interface SavedMeal`, matching the spec tables.
  - `entryNutrition(food, amount): {kcal:number;protein:number;carbs:number|null;fat:number|null}`
  - `makeEntry(food, amount, date, meal, id, now): DiaryEntry`
  - `dayTotals(entries): {kcal;protein;byMeal: Record<Meal,{kcal;protein}>}`

**Tests:**
- Trend: [100, 102, 101] gives a trend of [100, 100.2, 100.3].
- The reference case gives the values in Global Constraints.
- The BMR floor applies when the rate is 5 kg/week.
- An incomplete profile gives `null`.
- `ageOn('2001-02-10','2027-02-09')` = 25 and `('2001-02-10','2027-02-10')` = 26.
- per100g: 150 g of 120 kcal/100 g = 180 kcal.
- perServing: 2 × 95 = 190.
- Unknown carbs stay null.
- `dayTotals` per meal.
- `localDate(new Date(2026,0,5,23,59))` = '2026-01-05'.

Steps: RED → implement → GREEN → commit `feat(engine): bodyweight trend and nutrition targets`.

### Task 2: Data v2, repo and backup v2
**Files:**
- Modify: `src/data/db.ts` (`version(2)`), `src/data/repo.ts`, `src/data/schema.ts`, `src/data/backup.ts`.
- Test: `src/data/nutrition-data.test.ts`.

**Produces:**
- `Meta.profile?: Profile`.
- Repo functions:
  - `logWeight(db,date,kg)`
  - `deleteWeight(db,date)`
  - `saveProfile(db,p)`
  - `putFood(db,f)`
  - `deleteFood(db,id)`
  - `findFoodByBarcode(db,code)`
  - `addEntries(db, entries[])`
  - `putDiaryEntry(db,e)` (the existing `updateEntry` is for workout sessions, so diary edits get their own name)
  - `deleteDiaryEntry(db,id)`
  - `putSavedMeal(db,m)`
  - `deleteSavedMeal(db,id)`
  - `copyMeal(db, fromDate, meal, toDate, newId, now)`
- Backup `schemaVersion: 2`. Import accepts 1 or 2.

**Tests:**
- Opening a v1-shaped database (created with `version(1)` only) and then `GslpDb` keeps sessions.
- Logging the same date twice replaces the weight.
- A v2 round-trip covers weights, foods, diary, saved meals and the profile.
- A v1 backup imports, with the new tables empty.
- `copyMeal` copies snapshots with new ids.

Commit: `feat(data): v2 schema for bodyweight and food`.

### Task 3: Open Food Facts client
**Files:** `src/data/off.ts` and its test (fixture JSON inline).

**Produces:**
- `mapProduct(code: string, p: unknown): Food | null`
- `lookupBarcode(code, fetchFn = fetch): Promise<Food | null | 'offline'>`
- `searchFoods(q, fetchFn = fetch): Promise<Food[] | 'offline'>`

**Tests:**
- Mapping kcal, protein, carbs and fat, plus `servingG`.
- kcal derived from kJ.
- No energy value gives null.
- A 404 / `status: 0` gives null.
- A rejected fetch gives 'offline'.
- The search URL is the UK host and contains only search params plus `app_name`.

Commit: `feat(data): Open Food Facts client`.

### Task 4: Profile settings, Home cards, tabs
**Files:**
- `src/ui/pages/Settings.tsx`: a ProfileCard with its own Save.
- `src/ui/pages/Dashboard.tsx`: Today and Log weight cards, plus a Plates link.
- `src/ui/NavBar.tsx`: Home · Food · Progress · History · Settings.
- `src/ui/App.tsx`: the `/food` route.
- `src/ui/useAppData.ts`: add `profile`, `weights`, `diaryToday`, `targets`.
- A placeholder `Food.tsx`.
- Tests.

**Tests:**
- The profile form produces the readout "2780 kcal" for the reference inputs.
- Log weight from Home saves today's weight.
- The Today card shows "kcal left" once a profile and a weight exist.
- The nav has Food and no Plates tab; Home has a "Plate calculator" link.

Commit: `feat(ui): profile targets, log weight, today card`.

### Task 5: Food diary
**Files:** `src/ui/pages/Food.tsx`, `src/ui/components/AddFood.tsx`, `src/ui/components/FoodForm.tsx`, `src/ui/components/AmountStep.tsx`, with tests.

**Tests:**
- Quick add 500 kcal / 30 g to Lunch: the totals and "left" update.
- Create a food (per 100 g), add 150 g: 180 kcal.
- Tap an entry, change the grams, and it updates; delete removes it.
- Save Breakfast as a meal, go to the next day, add the saved meal, and the items appear.
- Copy Breakfast to tomorrow.
- Date arrows change the day.

Commit: `feat(ui): food diary`.

### Task 6: Search and scan
**Files:** `src/ui/components/FoodSearch.tsx`, `src/ui/components/Scanner.tsx`, `public/zxing/zxing_reader.wasm` (copied from `node_modules` by a `postinstall`/`prebuild` script), and the scanner's config.

**Tests (detector and getUserMedia injected or mocked):**
- Search shows results from an injected fetch and choosing one leads to the amount step.
- A scan with the barcode found locally goes straight to the amount step.
- A scan with the barcode found on Open Food Facts saves the food and goes to the amount step.
- A scan with the barcode not found opens the New food form with the barcode filled in.
- Closing the scanner stops every track.
- getUserMedia rejected shows the permission help.

Commit: `feat(ui): barcode scan and food search`.

### Task 7: Bodyweight in Progress
**Files:**
- `src/ui/components/LineChart.tsx`: optional `trend` series. With it, the raw points are drawn as dots and the trend as the line, with a legend.
- `src/ui/pages/Progress.tsx`: a Bodyweight chip, placed first.
- Tests.

**Tests:**
- The chart with a trend renders dots, one line and a legend.
- Progress → Bodyweight shows the latest trend and the 7-day change.

Commit: `feat(ui): bodyweight chart`.

### Task 8: Docs, deploy, verify
- Update the README.
- Run the full suite and the build. Check the preview at phone size with sample data, then clear it.
- Fast-forward main, push, wait for the Actions run, check the live site and the wasm URL (200).
