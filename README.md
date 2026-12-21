# Lifts

A workout log with bodyweight and calorie tracking. It runs on an iPhone as an installed web app (PWA). Use the built-in GreySkull LP preset, which works out your weights for you, or build your own plan and log it freely.

- **Local-first.** Everything is stored on your phone, in the browser's IndexedDB. There's no server, no account and no tracking. The only thing that ever leaves the phone is a barcode number or search words, sent to Open Food Facts when you scan or search for a food.
- **Works offline** once installed, so no gym signal is fine.
- **Weights look after themselves.** Current weights are always worked out from your logged history: progression, deloads, rounding to the plates you actually have, and accessory double progression. If you edit or delete an old workout, everything after it is recalculated.

Design: [`docs/superpowers/specs/2026-12-18-gslp-tracker-design.md`](docs/superpowers/specs/2026-12-18-gslp-tracker-design.md), [bodyweight and nutrition](docs/superpowers/specs/2026-12-18-bodyweight-and-nutrition-design.md), [setup, own plans and personalisation](docs/superpowers/specs/2026-12-18-multi-user-setup-design.md)

## Sharing with someone else

Send them the app address. They open it in Safari and tap **Share → Add to Home Screen**. On first launch they get a short setup:

1. Name, sex, date of birth and height.
2. Bodyweight, in kg or stone & lb.
3. Goal (activity level and weekly loss), with their calorie and protein targets.
4. Plan: the GSLP preset (then starting weights), or their own workouts.
5. A colour: red, orange, green, teal, blue or purple.

Their data stays on their phone, completely separate from yours. There are no accounts. To try setup yourself without touching your own data, open the address in a Safari private tab.

## Using it

1. **First run:** the setup screens walk you through everything (see above). Adjust your bar, plates, dumbbells and cable stacks later under Settings → *Equipment* if they differ from the defaults. Name, bodyweight unit and colour are in Settings → *Profile & targets*.
2. **Home (GSLP preset)** shows the next workout in the rotation (A1, B1, A1 / A2, B2, A2). Missing a day doesn't skip a workout.
3. **During a workout:**
   - Tap a set to log the target reps.
   - Tap the last (AMRAP) set to enter how many reps you got.
   - Tap a logged set to change or clear it.
   - Tap the weight to change today's weight.
   - The rest timer starts each time you log a set.
4. **Finish** saves the workout and works out the next weights. A failed set (under 5 reps) deloads that lift by 10%, rounded down to a weight you can load. Lifts you skip or don't finish keep their weight.
   **Own plan:** Settings → *Plan* switches between the GSLP preset and your own plan; your history is kept either way.
   - Build named workouts (Push, Pull, Legs…) in order. Each exercise gets sets × reps and a rest time.
   - Pick exercises from 32 common lifts or create your own (barbell, dumbbells, machine/cable or bodyweight).
   - Home suggests the next workout in order; *Choose workout* picks another.
   - Each exercise starts at what you last lifted. − / + move by a plate step (barbell), through your dumbbell sizes, or 2.5 kg; you can also type the weight.
   - The first time you do an exercise, enter a weight before logging a set. Bodyweight exercises count added weight, so 0 means bodyweight only.
   - *+* adds a set. There's no automatic progression: you decide when to go up.
5. **History:** tap any workout to fix a typo. Weights after it are recalculated. At the top, your **streak** counts weeks in a row (Monday to Sunday) with at least your target number of workouts (Settings → *Workouts per week*, default 3); the current week never breaks it before Sunday is over. The **calendar** marks workout days (tap one to open it) and weigh-in days.
6. **Progress:** pick any lift you've logged to see its working-weight chart (amber ▲ marks deloads), its estimated one-rep max (Epley) and its records: heaviest weight, best estimated 1RM and most reps at each weight. Touch a chart to read individual workouts; *Show data* lists every point. The **Bodyweight** chip shows your weigh-ins with a smoothed trend line.
7. **Bodyweight:** tap *Log weight* on Home (one weigh-in per day; logging again replaces it). The trend (an exponentially smoothed average) is what the calorie maths uses, so one salty meal doesn't move your target.
8. **Calorie and protein targets:** fill in Settings → *Profile & targets* (sex, date of birth, height, activity, weekly loss rate, protein per kg). Calories come from the Mifflin-St Jeor formula × your activity level, minus the deficit for your loss rate (7,700 kcal per kg), and are never set below your BMR. Protein defaults to 1.2 g per kg of trend weight. It's an estimate, not medical advice.
9. **Progress photos:** in *Log weight*, tap **Add photo** to take one or pick one from your library. It's tied to that day's weigh-in, shrunk on the phone (about 200 KB) and never leaves it. Photos are hidden until you turn on **Show photos** in Settings → *Profile & targets*. Then the Bodyweight chart rings check-ins that have a photo: touch near one and tap *View photo*, or use the View buttons under *Show data*. **Compare photos** puts two side by side with the weight change between them.
10. **Recipes:** in *+ Add food* → My foods, tap **New recipe**. Add each ingredient as you weighed it raw, then weigh the whole cooked dish (without the pot) and enter that. The recipe becomes a food you log by grams, like any other. *Edit* changes it for future logs only; days already logged keep what they had.
11. **Food:** each day has Breakfast, Lunch, Dinner and Snacks. *+ Add food* offers Recent, **Scan** (barcode), **Search** (Open Food Facts), My foods, Saved meals and Quick add. Tap an entry to change the amount or delete it; a meal's ⋯ menu saves it as a meal, copies it to another day or clears it. Each entry keeps its own copy of the nutrition, so editing a food later never changes past days. An empty meal offers **Copy yesterday's …**, and an empty day **Copy all of yesterday**. Scanned foods say their values are *as sold*; when Open Food Facts also has *prepared* values (pasta, rice, powders) you can switch to those and weigh it cooked. The scanner has a **Flash** button when the phone allows it.
12. **Calorie target from your own logs:** after about 3 weeks of logging food and weighing in (at least 14 complete days and 6 weigh-ins), Home suggests a target from how much you actually ate and how fast your weight actually changed. Tap *Use* or *Not now*; it checks again a week later. Settings shows when your target came from your logs, with *Use the formula instead*.

### iPhone limitations

- The rest timer can't alert you while the phone is locked or the app is in the background. iOS doesn't allow that for web apps. The app keeps the screen awake during a workout and beeps when rest is over while it's on screen.
- **Barcode scanning** needs camera permission. If iOS asks every time, that's normal for Home Screen web apps. If it's blocked, allow it in iPhone Settings → Safari → Camera. Scanning and search need signal the first time you see a product; after that it's saved in My foods and works offline. Products missing from Open Food Facts can be added by hand from the scan screen.
- **Your data only lives on the phone.** Deleting the Home Screen app, or clearing Safari website data, deletes it. Back up (below).

## Backups

Settings → Backup → **Export** opens the share sheet. Choose *Save to Files* and put it in iCloud Drive. Home reminds you after every 10 workouts without a backup.

Home reminds you once 5 photos aren't in a backup. Photos are left out unless you tick **Include photos** (it shows roughly how big the file will be). A backup without photos restores everything else and keeps the photos already on the phone.

**Import** replaces all data on the phone with the backup file. Files that aren't valid backups are rejected and nothing is changed.

## Development

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + UI tests (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build (service worker included)
```

Layout:

| Path | What |
|---|---|
| `src/engine/` | Pure progression engine: weights, plates, programme, progression. No UI or storage imports (a test enforces this). |
| `src/data/` | IndexedDB via Dexie, plus validated JSON backup/restore. |
| `src/ui/` | React screens and components. |
| `scripts/make-icons.mjs` | Regenerates the app icons (`node scripts/make-icons.mjs`). |

## Deploying (GitHub Pages, free)

1. Create a **public** repository on GitHub. Free accounts only get Pages on public repos. That publishes the app's code, but never your workout data, which stays on your phone.
2. Push this repo to it: `git remote add origin <repo URL>` then `git push -u origin main`.
3. On GitHub, go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Every push to `main` runs `.github/workflows/deploy.yml`, which installs, runs the tests, builds and deploys. The app appears at `https://<username>.github.io/<repo>/`.

The workflow sets `BASE_PATH=/<repo>/` so the app works under that sub-path.

Cloudflare Pages also works (build command `npm run build`, output `dist`). `public/_headers` sets cache headers there; GitHub Pages ignores that file.

### Installing on the iPhone

Open the address in **Safari**, tap **Share → Add to Home Screen**, then open it from the Home Screen icon.

### Getting the new name and icon on an already-installed app

The app is now called **Lifts**, with a grey barbell icon. Inside, your title says "<your name>'s Lifts" once you add your name in Settings → Profile.

iOS keeps the name and icon an app had when you added it to the Home Screen. Everything inside the app updates by itself. To pick up a new name or icon without losing data:

1. In the app, go to **Settings → Backup → Export** and save the file to Files / iCloud Drive.
2. Press and hold the Home Screen icon, choose **Remove App**, then **Delete from Home Screen**.
3. In **Safari**, open the app address, then tap **Share → Add to Home Screen**.
4. Open the new icon. On the setup screen, under **Restore from a backup**, tap **Import** and pick the file.

### Updating

Push to the main branch and GitHub Actions rebuilds and redeploys automatically (about a minute). Open the app, close it, and open it again to get the new version. Your data isn't touched: storage upgrades are handled by Dexie schema versions.

## Data format

The export is JSON: `{ app: "gslp-tracker", schemaVersion: 3, exportedAt, settings, plan, sessions, overrides, profile, weights, foods, diary, savedMeals, recipes, weeklyTarget?, photos? }`.
- `photos` (only when included) is `[{ date, width, height, addedAt, data }]`, with `data` a base64 JPEG.
- Every logged set is in `sessions[].entries[].sets[]`. Own-plan sessions have `kind: "custom"` and the workout name, and each set stores its own `weightKg`.
- Every food entry (with its nutrition) is in `diary[]`.

`schemaVersion: 2` backups import with the GSLP preset. Older `schemaVersion: 1` backups still import too; they restore your workouts and settings and leave your food diary, weigh-ins and profile as they are.
