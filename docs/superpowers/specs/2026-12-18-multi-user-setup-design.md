# Lifts — setup for anyone, personal name and colour

This builds on the earlier specs, which all still apply unless this one changes them.

## Agreed with David

- Anyone can use the app **on their own phone**, from the same address. Each person's data stays on their phone; there are no accounts.
- A new person gets a **setup flow** on first launch.
- The shared Home Screen name is **"Lifts"**. Inside the app, the title is **"<Name>'s Lifts"**.
- **6 preset accent colours** on the dark theme.
- **Bodyweight can be in kg or stone & lb.** Lifting stays in kg, and height stays in ft/in.

## Colours

Each colour is an accent with dark button text (`--accent-ink: #0e0f12`).

**Why dark text.** White text on red is 3.8:1, below the 4.5:1 minimum, and the same is true for every accent here. That includes David's current red buttons, which change to dark text.

| Id | Name | Accent |
|---|---|---|
| red | Red | `#f05252` (default; David's existing installs keep red) |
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
- `stLbToKg(st, lb)` returns kg to 0.1.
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
5. **Starting weights:**
   - The main lifts and enabled accessories, using `defaultSettings()` start values.
   - The tip: "Not sure? Start light — the app adds weight every time you succeed."
   - A note that the bar, plates and equipment can be changed in Settings.
6. **Colour:** 6 swatch buttons with names (aria-pressed). Tapping one applies it straight away as a preview.
   - *Finish* saves, in one transaction:
     1. The settings.
     2. The profile, including name, theme and unit.
     3. Today's weigh-in.
   - Then it applies the colour and goes to Home.

Nothing is saved before *Finish*, except a restore. Leaving the flow halfway therefore starts it again next launch.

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
- **Setup:**
  - A full run creates the settings, the profile (name, theme, unit), and today's weigh-in in kg when entered in stone.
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
