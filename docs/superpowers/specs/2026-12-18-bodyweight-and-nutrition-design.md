# David's Lifts — Bodyweight and nutrition

This builds on the v1 and progress specs. Everything there still applies unless this document changes it.

## Agreed with David

- Daily bodyweight logging with a smoothed trend line.
- Calorie and protein targets from a **formula only** (no adaptive adjustment, no manual override). Default loss rate **0.5 kg/week**.
- A food diary that tracks **calories and protein**. Carbs and fat are stored when known but never targeted. Sections: **Breakfast / Lunch / Dinner / Snacks**.
- My foods, saved meals, recent foods, quick add, copying a meal to another day.
- Barcode scan and name search via **Open Food Facts**, free with no key. Only the barcode or search words leave the phone.
- It all ships as one update.

## Calculations (engine, pure, unit tested)

### `src/engine/body.ts`

- `trendSeries(weights)`
  - **Input:** `{ date: 'YYYY-MM-DD', kg }[]`.
  - **Output:** `{ date, kg, trendKg }[]`, sorted by date.
  - **Method:** an exponentially smoothed average with α = 0.1, applied once per weigh-in. The first trend value is the first weigh-in. Values are rounded to 0.1 kg.
- `latestTrendKg(weights)`: the trend at the last weigh-in, or `null`.

### `src/engine/nutrition.ts`

**`ageOn(dob: 'YYYY-MM-DD', today)`:** whole years.

**`bmr({ sex, kg, cm, age })`** uses Mifflin-St Jeor:
- `10·kg + 6.25·cm − 5·age + 5` for male.
- `− 161` instead of `+ 5` for female.

**Activity multipliers:**

| Level | Multiplier |
|---|---|
| Sedentary | 1.2 |
| Lightly active | 1.375 |
| Moderately active | 1.55 |
| Very active | 1.725 |

**`targets(profile, trendKg, today)`** returns `{ bmr, maintenance, calories, protein }`:
- `maintenance = bmr × multiplier`.
- `deficit = rateKgPerWeek × 7700 / 7`, so 0.5 kg gives 550.
- `calories = max(round10(maintenance − deficit), round10(bmr))`. **BMR is the floor.**
- `protein = round5(proteinPerKg × trendKg)`. Default 1.2 g/kg.
- **Reference case:** male, 140 kg, 182.9 cm, age 25, lightly active, 0.5 kg/week.
  - BMR ≈ 2,423.
  - Maintenance ≈ 3,332.
  - Calories ≈ 2,780.
  - Protein 170.
- The function returns `null` if the profile is incomplete or there is no weigh-in.

**Food maths:**
- `entryNutrition(food, amount)`: a food is either
  - `per100g` (`amount.grams`): scales by grams/100; or
  - `perServing` (`amount.servings`): scales by servings.

  It returns kcal, protein, carbs and fat. kcal is rounded to whole numbers, the others to 0.1 g. Carbs and fat stay `null` when unknown.
- `dayTotals(entries)`: kcal and protein, summed per meal and for the whole day.

## Data

Dexie schema `version(2)`. It adds stores and keeps all v1 data.

| Store | Key / indexes | Record |
|---|---|---|
| `weights` | `date` | `{ date, kg }` (one per day; logging again replaces it) |
| `foods` | `id, barcode, name` | `{ id, name, brand?, barcode?, basis: 'per100g'|'perServing', kcal, protein, carbs?, fat?, servingG?, servingLabel?, source: 'custom'|'off', updatedAt }` |
| `diary` | `id, date` | `{ id, date, meal: 'breakfast'|'lunch'|'dinner'|'snacks', name, brand?, foodId?, amount: { grams? , servings? }, kcal, protein, carbs?, fat?, createdAt }` |
| `savedMeals` | `id` | `{ id, name, items: Omit<DiaryEntry,'id'|'date'|'meal'|'createdAt'>[] }` |

- `meta.profile`: `{ sex?, dob?, heightCm?, activity?, rateKgPerWeek: 0.5, proteinPerKg: 1.2 }`.
- **Diary entries store a nutrition snapshot.** Editing or deleting a food never changes past days.
- **Recent foods:** the last 20 distinct foods logged, worked out from the diary.
- **Backups:** `schemaVersion: 2` includes the profile, weights, foods, diary and saved meals. Importing a v1 file still works, with the new sections left empty. All of it is validated with zod.

## Screens

**Tabs:** **Home · Food · Progress · History · Settings**. The plate calculator stays at `#/plates`, reached from a "Plate calculator" link on Home. Per-lift plates still show during workouts.

**Home** gets two new cards above the workout:
- **Today:** calories left (the target minus what's been eaten) and protein so far against its target, tapping through to Food. Without a profile it says "Set up your profile to get targets".
- **Log weight:** opens a sheet with a stepper (0.1 kg steps, starting at your last weigh-in) and saves today's weight.

**Food (`#/food`):**
- **Date bar:** ‹ today › arrows. Future days are allowed, for planning.
- **Summary:** eaten, target and left for calories; eaten and target for protein.
- **Four meal sections,** each listing its entries (name, amount, kcal, protein) with a meal subtotal.
  - Tap an entry to edit the amount or delete it.
  - Each section has **Add food**.
  - The section menu offers: **Save as meal**, **Copy to…** (today or tomorrow; another date via a date input), and **Clear**.
- **Add food** opens a full-screen sheet with tabs:
  - **Recent.**
  - **My foods**, with a "New food" form.
  - **Saved meals**, which add every item in the chosen meal.
  - **Search**, which runs when you submit, not on every keystroke.
  - **Scan.**
  - **Quick add:** name (optional), kcal, protein.
- Choosing a food opens an **amount step**: grams (or servings), with a live preview of kcal and protein, then Add.

**Scan:**
- **Library:** the `barcode-detector` ponyfill. Its zxing **wasm file is self-hosted** in the app's own `public/` folder (not a CDN), so it's cached for offline use and makes no third-party requests.
- **Formats:** EAN-13, EAN-8, UPC-A and UPC-E.
- **Camera:** the rear camera (`facingMode: 'environment'`) in a viewfinder. The camera stops as soon as a code is read or the sheet is closed.
- **After a read:**
  1. Look in local `foods` by barcode first.
  2. If it isn't there, fetch from Open Food Facts, save it to `foods` with `source: 'off'`, and go to the amount step.
  3. If it isn't found anywhere, open the New food form with the barcode filled in.
- **Errors:**
  - Camera permission denied: explain how to allow it.
  - No signal: "Can't look this up offline — add it as a new food."

**Open Food Facts client (`src/data/off.ts`):**
- **Product:** `https://world.openfoodfacts.org/api/v2/product/{code}?fields=product_name,brands,nutriments,serving_size,serving_quantity`.
- **Search:** `https://uk.openfoodfacts.org/cgi/search.pl?search_terms=…&search_simple=1&json=1&page_size=20&fields=code,product_name,brands,nutriments,serving_size,serving_quantity`.
- **Mapping:**
  - `energy-kcal_100g`, falling back to `energy-kj_100g / 4.184`.
  - `proteins_100g`, `carbohydrates_100g` and `fat_100g`.
  - `serving_quantity` becomes `servingG`.
  - Products with no energy value are skipped.
- **Identity:** requests identify the app only as `app_name=gslp-tracker`. No personal data is sent.

**Progress** gets a **Bodyweight** chip, placed first. It shows a chart of the weigh-ins as dots and the trend as a line. With two series there's a legend: "● Weigh-in — Trend". The cards show the latest trend, the change over 7 days and the change since the first weigh-in.

**Settings** gets a **Profile & targets** section:
- Sex (Male/Female; no default, must be chosen).
- Date of birth.
- Height in feet and inches (stored in cm).
- Activity level, with a one-line description each.
- Weekly loss rate: 0 / 0.25 / 0.5 / 0.75 / 1 kg.
- Protein in g/kg.
- A live readout of BMR, maintenance and target, with the note "Estimate from the Mifflin-St Jeor formula — not medical advice."

## Testing

- **Engine:**
  - Trend smoothing values.
  - BMR, maintenance and target for the reference case.
  - The BMR floor applies when the deficit is too large.
  - `null` when the profile is incomplete.
  - Age calculated on either side of a birthday.
  - `entryNutrition` per 100 g and per serving, with carbs and fat staying null.
  - `dayTotals` per meal.
- **OFF mapping:** using fixed JSON samples. kcal from kJ when kcal is missing; products with no energy value are skipped; `servingG` is filled in. Network calls are injected so tests never hit the internet.
- **Data:**
  - The v1 → v2 upgrade keeps existing sessions.
  - Logging a weight on the same date replaces it.
  - Backup v2 round-trips.
  - A v1 backup still imports.
  - Saved-meal items keep their snapshots.
- **UI:**
  - Log weight from Home.
  - Add a quick add; the Food totals and "left" update.
  - Add a My food by grams.
  - Save a meal and re-add it on another day.
  - Copy breakfast to tomorrow.
  - Profile settings update the target readout.
  - The Bodyweight chart renders.
  - Scan sheet:
    - With a mocked detector returning a barcode, the found product leads to the amount step.
    - When the product isn't found, the New food form opens with the barcode.
- **Manual on the iPhone after deploy (David):** scan a real product and allow camera access.
