# Lifts — recipes, calendar and streak, photo backup reminder

Builds on the earlier specs, which still apply unless this one changes them.

## Agreed with David

- **Recipes** are logged **by grams of the cooked dish**.
- **The streak** counts **weeks in a row hitting a workout target**. The target is 3 by default and can be changed.
- **The calendar** on History marks **workout days and weigh-in days**.
- **Home reminds you to back up photos** after **5 new photos** since the last backup that included photos.

## 1. Recipes

### Making a recipe
- **Where:** Food → *+ Add food* → **My foods** gets a **New recipe** button. Recipes are listed in My foods with a "Recipe" tag, and tapping ⋯ on one gives **Edit recipe** and **Delete recipe**.
- **The editor** (a full-screen sheet) has:
  - **Name**: 1–60 characters, trimmed.
  - **Ingredients**: each added with the same pickers as logging (Recent, Search, Scan, My foods), with an amount in grams or servings. Ingredients are shown as "name · amount · kcal". Each can be removed, or its amount changed.
  - **Cooked weight (g)**: the whole finished dish, weighed in the pot or dish without the pot. Required, 1–20,000 g.
  - **A running summary**: total kcal and protein for the whole dish, and per 100 g cooked.
- **Copying ingredient values:** each ingredient keeps its own copy of its nutrition, like saved meals and the diary already do. Editing a food later doesn't change recipes made with it.
- **Missing values:** if any ingredient has no carbs (or fat), the recipe's carbs (or fat) are unknown (`null`), as with food totals today.

### What a recipe becomes
- Saving a recipe creates or updates a **food** in My foods:
  - `source: 'recipe'`, `basis: 'per100g'`;
  - nutrition = ingredient totals ÷ cooked weight × 100;
  - `recipeId` set.
- So it logs exactly like any per-100 g food: pick it, enter grams, choose a meal. It appears in Recent too.
- **Editing a recipe** updates that food. Entries already logged keep their own copy, as for every food.
- **Deleting a recipe** removes it and its food (confirmed with a second tap). Logged entries stay.

### Storage
- Dexie **version 4** adds `recipes: 'id'`, holding `{ id, name, items: MealItem[], cookedG, foodId, updatedAt }`. It also indexes photos by `addedAt` (see §3).
- `Food.source` gains `'recipe'`, and Food gains `recipeId?`.
- **Backups:** `recipes` is an optional array in schemaVersion 3 (the same approach as photos).
  - A backup without it keeps the phone's recipes only if their food is in the backup. Otherwise their food would be gone, so they're dropped.
  - A backup with it replaces them.

## 2. Calendar and streak (History)

### Calendar
- **A month grid at the top of History**, with weeks starting on Monday and **‹ ›** to change month. It starts on the current month, and you can't go past it.
- **Each day shows:**
  - a filled accent dot if a workout was finished that day;
  - a small muted dot if there's a weigh-in;
  - today outlined.
- **Tapping a workout day** opens that workout (the latest, if there are two). Other days do nothing.
- **Accessibility:** each day is labelled, e.g. "Mon 5 Jan: workout, weigh-in". Workout days are buttons.

### Streak
- **Weeks run Monday–Sunday.** A week counts when it has at least the target number of finished workouts (GSLP and own-plan workouts both count).
- **The streak** is the number of counted weeks in a row, ending with last week. The current week adds 1 as soon as it reaches the target, and it never breaks the streak before Sunday is over.
- **Shown above the calendar:** "**4 weeks** in a row hitting 3 workouts" and "Best: 9 weeks". With no streak: "Hit 3 workouts this week to start a streak."
- **The target** is set in Settings → *Workouts per week* (1–7, default 3), stored as `meta.weeklyTarget`.

## 3. Photo backup reminder

- `photos` is indexed by `addedAt`, so new photos can be counted without loading the images.
- A backup made **with photos** records `meta.photosExportedAt = exportedAt`.
- **New photos** = photos whose `addedAt` is after `photosExportedAt` (or all photos, if there has never been a backup with photos). Replacing a photo makes it new again.
- **When there are 5 or more**, Home shows a card: "5 photos aren't in a backup. Settings → Backup → Export with *Include photos* ticked." The card has a link to Settings, and it goes away after a backup with photos.

## Not included

- Portions as a way to log recipes. You chose grams.
- Nutrition for raw versus cooked ingredients: you enter ingredients as you weighed them, and the cooked weight does the rest.
- Sharing recipes.
- Food days on the calendar.
- A daily streak.

## Testing

- **Engine:**
  - Recipe maths: totals, per 100 g, missing carbs and fat.
  - Weekly streak: rest days, the current unfinished week, week boundaries on Monday, the best streak, and a target change.
  - Calendar month building: Monday start, months starting on Sunday, leap years.
- **Data:**
  - Saving a recipe creates or updates its food. Deleting it removes both, and past diary entries stay.
  - The Dexie v4 upgrade keeps every store, photos included.
  - Backups round-trip recipes, and older backups import.
  - The count of new photos, and that an export with photos resets it.
- **UI:**
  - Make a recipe from two foods, set the cooked weight, log 350 g, and check the diary kcal.
  - Edit the recipe; the logged entry is unchanged.
  - Calendar dots and labels; tapping a workout day opens it; month navigation.
  - The streak text, and the target set in Settings.
  - The photo reminder appears at 5 and goes away after a backup with photos.
