# Recipes, Calendar & Streak, Photo Backup Reminder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Recipes logged by cooked grams, a History calendar with a weekly streak, and a Home reminder to back up new photos.
**Spec:** `docs/superpowers/specs/2026-12-19-recipes-calendar-design.md`

## Global constraints
- Everything stays on the phone.
- `schemaVersion` stays 3: `recipes` is optional, like `photos`.
- Logged diary entries never change when a food or recipe changes.
- Weeks start on Monday. Days are local `YYYY-MM-DD` dates.
- The engine stays pure: no React, Dexie or UI imports.

## Rulings made while planning
- **Recipe kcal per 100 g is rounded to whole kcal**, and protein, carbs and fat to 0.1 g, matching the rest of My foods.
  - Cost if wrong: under 0.5 kcal per 100 g.
- **Recipe management:**
  - Each recipe row in My foods gets an **Edit** button, and Delete lives inside the editor (tap twice).
  - The spec said a ⋯ menu with both. This is fewer taps, and nothing else in My foods uses ⋯.
- **Ingredient picking:** the editor reuses the Add food sheet in a "pick" mode.
  - It has Recent, Search, Scan and My foods. Saved meals and Quick add are left out.
  - Recipes can't contain recipes, so recipe foods are hidden from the picker. This avoids loops.
- **A workout's day** is the local date of its `startedAt`.

## Review focus
1. **Old data:**
   - The Dexie v4 upgrade keeps all stores, including photos with their bytes.
   - Older backups import, and a backup without recipes drops only recipes whose food is gone.
2. **Recipe edits:**
   - An edit must never change past diary entries.
   - Deleting a recipe must not leave a stray food behind, and deleting the recipe's food must not leave a stray recipe either.
3. **Streak edge cases:**
   - week boundaries, Sunday→Monday, the clocks changing (BST);
   - the current week before it hits the target;
   - a target change mid-streak;
   - two workouts on one day.
4. **Calendar:**
   - months starting on Sunday, leap years;
   - no navigating into future months;
   - tapping a day with two workouts.
5. **The photo reminder:** replacing a photo counts as new, an export *without* photos doesn't clear the reminder, and restoring a backup doesn't nag straight away.

## Tasks
1. **Recipe engine.**
   - `src/engine/recipes.ts`:
     - `Recipe`;
     - `recipeTotals(items): Nutrition`;
     - `recipeFood(recipe, now): Food`.
   - Food gains `source: 'recipe'` and `recipeId?`.
   - Tests.
2. **Recipe data.**
   - Dexie v4: `recipes: 'id'` and `photos: 'date, addedAt'`.
   - Repo functions:
     - `saveRecipe(db, recipe, now)` writes the recipe and its food together;
     - `deleteRecipe(db, id)`;
     - `deleteFood` also deletes a recipe pointing at that food.
   - Backup: `recipes` in export and import.
   - Tests.
3. **Recipe UI.**
   - AddFood gains an `onPickIngredient` mode.
   - `RecipeEditor.tsx`: a full sheet with name, ingredients, cooked weight, summary, Save and Delete.
   - MyFoods: New recipe, a Recipe tag, and Edit.
   - Tests.
4. **Streak and calendar.**
   - `src/engine/streak.ts`:
     - `weekStart(day)`;
     - `weeklyStreak(days, today, target) → { current, best, thisWeek }`;
     - `monthGrid(year, month0) → (string|null)[][]`.
   - `Calendar.tsx` and the streak line on History.
   - Settings "Workouts per week" saved to `meta.weeklyTarget`.
   - Tests.
5. **Photo reminder.**
   - `newPhotoCount(db, since)`.
   - `markExported` records `photosExportedAt` when the export included photos.
   - Home card.
   - Tests.
6. **Final.** README, fresh review, fixes, deploy.
