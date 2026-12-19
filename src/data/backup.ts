import { defaultPlan, type Recipe, type DiaryEntry, type Food, type PlanConfig, type Profile, type SavedMeal, type Session, type Settings } from '../engine';
import type { GslpDb } from './db';
import { getMeta } from './repo';
import { BackupSchema, type BackupFile } from './schema';

export { BackupSchema, type BackupFile };

export class BackupError extends Error {
  constructor(message: string) { super(message); this.name = 'BackupError'; }
}

function describe(issue: { path: PropertyKey[]; message: string }): string {
  return `${issue.path.map(String).join('.') || 'file'}: ${issue.message}`;
}

export interface BuiltExport { text: string; exportedAt: string; finishedCount: number; includedPhotos?: boolean }

/** Home asks for a backup once this many photos aren't in one. */
export const PHOTO_BACKUP_EVERY = 5;

/** Photos added (or replaced) since the last backup that included photos. Reads only the addedAt index. */
export async function newPhotoCount(db: GslpDb): Promise<number> {
  const since = (await getMeta(db))?.photosExportedAt;
  return since ? db.photos.where('addedAt').above(since).count() : db.photos.count();
}

function toBase64(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(s: string): ArrayBuffer {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Dates of photos that would go in a backup: only those with a weigh-in (a restore drops the rest). */
async function exportablePhotoDates(db: GslpDb): Promise<string[]> {
  const [photos, weights] = await Promise.all([db.photos.toCollection().primaryKeys(), db.weights.toCollection().primaryKeys()]);
  const days = new Set(weights);
  return photos.filter((d) => days.has(d));
}

/** How many photos a backup would include. Cheap: reads only keys. */
export const photoCount = async (db: GslpDb): Promise<number> => (await exportablePhotoDates(db)).length;

/** How many photos a backup would include and their stored size. Reads every photo, so only call it when asked. */
export async function photosSize(db: GslpDb): Promise<{ count: number; bytes: number }> {
  const dates = await exportablePhotoDates(db);
  let bytes = 0;
  for (const d of dates) bytes += (await db.photos.get(d))?.data.byteLength ?? 0;
  return { count: dates.length, bytes };
}

/** Build the backup file without recording anything. Refuses to build a file that could not be restored. */
export async function buildExport(db: GslpDb, opts: { includePhotos?: boolean } = {}): Promise<BuiltExport> {
  const meta = await getMeta(db);
  if (!meta) throw new BackupError('Nothing to export yet — set your starting weights first.');
  const sessions = await db.sessions.orderBy('startedAt').toArray();
  const overrides = await db.overrides.orderBy('at').toArray();
  const exportedAt = new Date().toISOString();
  const [weights, foods, diary, savedMeals, recipes] = await Promise.all([
    db.weights.orderBy('date').toArray(), db.foods.toArray(), db.diary.orderBy('date').toArray(), db.savedMeals.toArray(), db.recipes.toArray(),
  ]);
  const file = {
    app: 'gslp-tracker', schemaVersion: 3, exportedAt, settings: meta.settings, sessions, overrides, plan: meta.plan ?? defaultPlan(),
    ...(meta.profile ? { profile: meta.profile } : {}), weights, foods, diary, savedMeals, recipes,
    ...(meta.weeklyTarget ? { weeklyTarget: meta.weeklyTarget } : {}),
  };
  const check = BackupSchema.safeParse(file);
  if (!check.success) throw new BackupError(`Your data has a value that couldn't be restored (${describe(check.error.issues[0])}). Fix it in Settings first.`);
  const finishedCount = sessions.filter((s) => s.status === 'finished').length;
  if (!opts.includePhotos) return { text: JSON.stringify(file, null, 2), exportedAt, finishedCount };
  // Photos are added after the check (the app makes them, so they always pass) and encoded one at a time,
  // so a big library isn't held in memory several times over.
  const parts: string[] = [];
  for (const d of await exportablePhotoDates(db)) {
    const p = await db.photos.get(d);
    if (p) parts.push(JSON.stringify({ date: p.date, width: p.width, height: p.height, addedAt: p.addedAt, data: toBase64(p.data) }));
  }
  const body = JSON.stringify(file, null, 2);
  return { text: `${body.slice(0, body.lastIndexOf('}'))},\n  "photos": [${parts.join(',')}]\n}`, exportedAt, finishedCount, includedPhotos: true };
}

/** Record that a built export was actually saved (resets the backup reminder). */
export async function markExported(db: GslpDb, built: BuiltExport): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    if (meta) {
      await db.meta.put({
        ...meta, lastExportAt: built.exportedAt, finishedAtLastExport: built.finishedCount,
        ...(built.includedPhotos ? { photosExportedAt: built.exportedAt } : {}),
      });
    }
  });
}

export async function importData(db: GslpDb, text: string): Promise<void> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("That file isn't valid JSON.");
  }
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success) throw new BackupError(`That isn't a GSLP Tracker backup (${describe(parsed.error.issues[0])}).`);
  const data = parsed.data;
  const tables = [db.meta, db.sessions, db.overrides, db.weights, db.foods, db.diary, db.savedMeals];
  await db.transaction('rw', [...tables, db.photos, db.recipes], async () => {
    // An old (v1) backup has no food or bodyweight data: keep what's on the phone rather than wiping it.
    const before = await getMeta(db);
    const keepProfile = data.schemaVersion === 1 ? before?.profile : undefined;
    // Photos restored from this file are backed up already; photos kept from the phone keep their old state.
    const photosExportedAt = data.schemaVersion === 3 && data.photos ? data.exportedAt : before?.photosExportedAt;
    const toClear = data.schemaVersion === 1 ? [db.meta, db.sessions, db.overrides] : tables;
    await Promise.all(toClear.map((tb) => tb.clear()));
    await db.meta.put({
      ...(keepProfile ? { profile: keepProfile } : {}),
      id: 'meta', settings: data.settings as Settings, lastExportAt: data.exportedAt,
      finishedAtLastExport: data.sessions.filter((s) => s.status === 'finished').length,
      ...(data.schemaVersion !== 1 && data.profile ? { profile: data.profile as Profile } : {}),
      plan: data.schemaVersion === 3 ? (data.plan as PlanConfig) : defaultPlan(),
      // Older backups don't have the target: keep the phone's.
      ...((data.schemaVersion === 3 && data.weeklyTarget) || before?.weeklyTarget
        ? { weeklyTarget: (data.schemaVersion === 3 && data.weeklyTarget) || before?.weeklyTarget } : {}),
      ...(photosExportedAt ? { photosExportedAt } : {}),
    });
    await db.sessions.bulkPut(data.sessions as Session[]);
    await db.overrides.bulkPut(data.overrides);
    if (data.schemaVersion !== 1) {
      await db.weights.bulkPut(data.weights);
      await db.foods.bulkPut(data.foods as Food[]);
      await db.diary.bulkPut(data.diary as DiaryEntry[]);
      await db.savedMeals.bulkPut(data.savedMeals as SavedMeal[]);
    }
    // Recipes: a backup with them replaces the phone's. One without keeps those whose food it restored
    // (a v1 backup leaves foods alone, so it keeps them all).
    if (data.schemaVersion === 3 && data.recipes) {
      await db.recipes.clear();
      await db.recipes.bulkPut(data.recipes as Recipe[]);
    } else if (data.schemaVersion !== 1) {
      const foodIds = new Set(data.foods.map((f) => f.id));
      await db.recipes.filter((r) => !foodIds.has(r.foodId)).delete();
    }
    // A backup with photos replaces the phone's; one without keeps them. A photo needs its weigh-in.
    if (data.schemaVersion === 3 && data.photos) {
      const days = new Set(data.weights.map((w) => w.date));
      await db.photos.clear();
      await db.photos.bulkPut(data.photos.filter((p) => days.has(p.date)).map((p) => ({
        date: p.date, width: p.width, height: p.height, addedAt: p.addedAt, type: 'image/jpeg', data: fromBase64(p.data),
      })));
    }
  });
}
