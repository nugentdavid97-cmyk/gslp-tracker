# Progress Photos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** One photo per weigh-in, viewable from the bodyweight chart, with a compare view and optional photos in backups.
**Spec:** `docs/superpowers/specs/2026-12-19-progress-photos-design.md`

## Global constraints
- Photos never leave the phone. There's no network use.
- "Show photos" is off by default.
- Stored images: JPEG, with the longest side ≤ 1280 px.
- A photo always has a weigh-in on the same date.
- `schemaVersion` stays 3. `photos` is optional in the backup.

## Rulings made while planning
- **Image data is stored as an `ArrayBuffer` plus its type, not a `Blob`.** iOS Safari has a history of bugs with Blobs in IndexedDB, and an ArrayBuffer clones reliably everywhere. Cost if wrong: one conversion when reading.

## Review focus
1. **Existing data:** an upgrade to Dexie v3 must keep every store intact. Backups without photos must keep the phone's photos.
2. **Re-logging a day's weight** must not lose that day's photo. Saving the weight and photo together is atomic.
3. **Object URLs** must be revoked: no leaks while flicking through photos.
4. **Privacy:** with Show photos off, no photo can appear anywhere — chart, table, compare or Home.
5. **Memory:** big iPhone images must be decoded and shrunk without keeping the original.

## Tasks
1. **Data.**
   - Dexie v3 store `photos: 'date'`.
   - Repo functions:
     - `savePhoto(db, date, photo)`: needs a weigh-in.
     - `deletePhoto`.
     - `logWeightWithPhoto(db, date, kg, photo | null | undefined)`: `undefined` keeps the photo, `null` removes it.
     - `deleteWeight` also removes the day's photo.
   - Profile gains `showPhotos`.
   - Tests in `src/data/photos-data.test.ts`.
2. **Shrink.** `src/ui/photo.ts`:
   - `fitWithin(w, h, max)`.
   - `shrinkPhoto(file)`, which returns `{ data: ArrayBuffer, type, width, height }`.
   - `usePhotoUrl(photo)`: creates and revokes the object URL.
   - Tests with stubbed canvas and `createImageBitmap`.
3. **Log weight.** Add, replace and remove a photo in the Log weight sheet. Tests.
4. **Progress.**
   - LineChart: an optional `photo` flag on points, ring markers, a "View photo" button in the caption, and View buttons in the table.
   - The photo sheet, with Previous/Next and Remove.
   - Compare, and the "hidden" note.
   - Tests.
5. **Settings and backups.**
   - The Show photos switch.
   - The Include photos switch with its size estimate.
   - Import: replace or keep photos, and drop orphans.
   - Validation: JPEG only, under 2 MB.
   - Tests.
6. **Final.** README update, fresh review, fixes, deploy.
