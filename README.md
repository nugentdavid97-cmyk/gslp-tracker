# GSLP Tracker

A workout log for a modified Phrak's GreySkull LP programme. It runs on your iPhone as an installed web app (PWA).

- **Local-first.** Everything is stored on your phone, in the browser's IndexedDB. There's no server, no account and no tracking.
- **Works offline** once installed, so no gym signal is fine.
- **Weights look after themselves.** Current weights are always worked out from your logged history: progression, deloads, rounding to the plates you actually have, and accessory double progression. If you edit or delete an old workout, everything after it is recalculated.

Design: [`docs/superpowers/specs/2026-12-18-gslp-tracker-design.md`](docs/superpowers/specs/2026-12-18-gslp-tracker-design.md)

## Using it

1. **First run:** go to Settings and enter your starting weights. Adjust your bar, plates, dumbbells and cable stacks under *Equipment* if they differ from the defaults.
2. **Home** shows the next workout in the rotation (A1, B1, A1 / A2, B2, A2). Missing a day doesn't skip a workout.
3. **During a workout:**
   - Tap a set to log the target reps.
   - Tap the last (AMRAP) set to enter how many reps you got.
   - Tap a logged set to change or clear it.
   - Tap the weight to change today's weight.
   - The rest timer starts each time you log a set.
4. **Finish** saves the workout and works out the next weights. A failed set (under 5 reps) deloads that lift by 10%, rounded down to a weight you can load. Lifts you skip or don't finish keep their weight.
5. **History:** tap any workout to fix a typo. Weights after it are recalculated.

### iPhone limitations

- The rest timer can't alert you while the phone is locked or the app is in the background. iOS doesn't allow that for web apps. The app keeps the screen awake during a workout and beeps when rest is over while it's on screen.
- **Your data only lives on the phone.** Deleting the Home Screen app, or clearing Safari website data, deletes it. Back up (below).

## Backups

Settings → Backup → **Export** opens the share sheet. Choose *Save to Files* and put it in iCloud Drive. Home reminds you after every 10 workouts without a backup.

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

## Deploying (Cloudflare Pages, free)

1. Push this repo to GitHub (a private repo is fine).
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and pick the repo.
3. Use these build settings: framework *None*, build command `npm run build`, output directory `dist`.
4. Deploy. You'll get an HTTPS address like `https://gslp-tracker.pages.dev`.

`public/_headers` stops the service worker and `index.html` being cached, so updates arrive promptly.

Prefer not to connect GitHub? Run `npm run build`, then `npx wrangler pages deploy dist` (it asks you to log in to Cloudflare once).

### Installing on the iPhone

Open the address in **Safari**, tap **Share → Add to Home Screen**, then open it from the Home Screen icon.

### Updating

Push to the main branch and Cloudflare rebuilds automatically. Open the app, close it, and open it again to get the new version. Your data isn't touched: storage upgrades are handled by Dexie schema versions.

## Data format

The export is JSON: `{ app: "gslp-tracker", schemaVersion: 1, exportedAt, settings, sessions, overrides }`. Every logged set is in `sessions[].entries[].sets[]`.
