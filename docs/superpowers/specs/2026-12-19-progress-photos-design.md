# Lifts — progress photos

Builds on the earlier specs, which still apply unless this one changes them.

## Agreed with David

- **One photo per check-in.** It's tied to the weigh-in date and added from Log weight.
- On the Progress bodyweight chart, **tap a check-in to view its photo**.
- **Compare view:** two photos side by side, with the weight difference.
- **Backups:** photos are optional, through an "Include photos" switch.
- **Privacy:** photos never leave the phone. A **"Show photos"** switch is off by default.

## Storage

- **New Dexie store** `version(3)` (it only adds a store): `photos: 'date'`.
  - Each row is `{ date: 'YYYY-MM-DD', blob: Blob (image/jpeg), width, height, addedAt }`.
  - The key is the weigh-in date, so a check-in has at most one photo.
- **Shrinking on the phone** (`src/ui/photo.ts`, `shrinkPhoto(file)`):
  - Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })`, which handles iPhone HEIC and rotation. Fall back to `<img>` decoding.
  - Scale so the longest side is ≤ 1280 px, then encode as JPEG at quality 0.8 through a canvas.
  - The original is never stored. A file that can't be decoded gives the message "Couldn't read that photo. Try another."
- **Saving:** `savePhoto(db, date, photo)` only works if a weigh-in exists for that date (otherwise it throws `DataError`). `deletePhoto(db, date)` removes one.
  - `logWeight` keeps the existing photo when a day's weight is re-logged.
  - `deleteWeight` also deletes that day's photo. There's no delete-weigh-in button in the app today, so this only keeps the data tidy.
- **The "Show photos" switch** is `profile.showPhotos?: boolean` (default false), set in Settings → Profile & targets.

## Adding a photo

- **Log weight sheet:** an **Add photo** button opens a file input (`accept="image/*"`), where iOS offers Take Photo or Photo Library.
  - While shrinking, the sheet shows "Preparing photo…" and Save is disabled.
  - A thumbnail then shows with **Remove**.
  - Save stores the weight and photo together, in one transaction.
- If today already has a photo, the sheet shows it with **Replace** and **Remove**.

## Viewing (Progress → Bodyweight)

- **When "Show photos" is on:**
  - Check-ins with a photo get a ring marker on the chart (`circle.photo-dot`). The legend gains "Photo".
  - Tapping the chart picks the nearest check-in. If it has a photo, a **"View photo"** button appears in the readout under the chart (the chart already shows the tapped point there).
  - The data table lists the photo check-ins, each with a View button. That keeps it reachable without precise tapping and works for screen readers.
- **Photo sheet (full screen):**
  - The image, with alt text "Progress photo, <date>, <weight>".
  - Date, weight, and trend weight.
  - **Previous / Next** buttons, which skip check-ins without photos.
  - **Compare**, and **Remove photo** (tap twice to confirm).
- **When the switch is off:** no markers or View buttons. A muted line says "Progress photos are hidden — turn on Show photos in Settings" if any photos exist.
- **Images** are shown from object URLs, which are revoked when the sheet closes or moves on.

## Compare

- **Opening it:** from the photo sheet, or a **Compare photos** button on the Bodyweight view (shown when 2 or more photos exist and the switch is on).
- **Layout:** two photos side by side, defaulting to first and latest. Each side has a date picker (a `select` of photo dates).
- **Underneath:** "<later date> vs <earlier date>: −6.2 kg" (or lb in stone mode), using the weigh-ins. Trend change is shown too.

## Backups

- Export gets an **Include photos** switch (default off).
  - If on, the file adds `photos: [{ date, width, height, addedAt, data: '<base64 jpeg>' }]`.
  - The Export button then notes the approximate size ("about 4 MB").
- **`schemaVersion` stays 3.** `photos` is an optional field, so older app versions reject nothing new except that field (zod strips unknown keys).
- **Import:**
  - If the file has `photos`, the phone's photos are replaced with them.
  - If it has none, the photos on the phone are **kept**.
  - A photo is only imported if its date has a weigh-in in the file. Others are dropped.
  - Validation: the data must be base64 JPEG, under 2 MB decoded.

## Not included

- Several photos per check-in.
- Editing or cropping photos.
- Any upload or sync.

## Testing

- **Data:**
  - `savePhoto` needs a weigh-in.
  - Re-logging the weight keeps the photo.
  - `deleteWeight` removes it.
  - Saving the weight and photo together is all or nothing.
  - Backups round-trip with photos, and with photos off the phone's photos are kept.
  - A photo dated without a weigh-in is dropped on import.
  - An old v3 file without `photos` imports.
  - An oversized or non-JPEG photo is rejected.
- **Shrink:**
  - The longest side is ≤ 1280 with the aspect ratio kept.
  - Output is JPEG.
  - A bad file gives the error (canvas and `createImageBitmap` are stubbed in jsdom).
- **UI:**
  - Add a photo while logging weight; replace it; remove it.
  - The chart shows photo markers only with the switch on.
  - Tap → View photo → the sheet shows the date and weight; Previous/Next skip check-ins without photos.
  - The table's View buttons work.
  - Compare shows the weight difference in kg and in stone mode.
  - Object URLs are revoked.
- **Manual (David):** take a photo on the iPhone, check that it's upright and sharp, then export with photos and re-import.
