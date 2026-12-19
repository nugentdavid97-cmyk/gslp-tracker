import { defaultPlan, type DiaryEntry, type Food, type PlanConfig, type Profile, type SavedMeal, type Session, type Settings } from '../engine';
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

export interface BuiltExport { text: string; exportedAt: string; finishedCount: number }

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

/** How many photos there are and their stored size, for the export's "Include photos" switch. */
export async function photosSize(db: GslpDb): Promise<{ count: number; bytes: number }> {
  let count = 0, bytes = 0;
  await db.photos.each((p) => { count++; bytes += p.data.byteLength; });
  return { count, bytes };
}

/** Build the backup file without recording anything. Refuses to build a file that could not be restored. */
export async function buildExport(db: GslpDb, opts: { includePhotos?: boolean } = {}): Promise<BuiltExport> {
  const meta = await getMeta(db);
  if (!meta) throw new BackupError('Nothing to export yet — set your starting weights first.');
  const sessions = await db.sessions.orderBy('startedAt').toArray();
  const overrides = await db.overrides.orderBy('at').toArray();
  const exportedAt = new Date().toISOString();
  const [weights, foods, diary, savedMeals] = await Promise.all([
    db.weights.orderBy('date').toArray(), db.foods.toArray(), db.diary.orderBy('date').toArray(), db.savedMeals.toArray(),
  ]);
  const file = {
    app: 'gslp-tracker', schemaVersion: 3, exportedAt, settings: meta.settings, sessions, overrides, plan: meta.plan ?? defaultPlan(),
    ...(meta.profile ? { profile: meta.profile } : {}), weights, foods, diary, savedMeals,
    ...(opts.includePhotos
      ? { photos: (await db.photos.orderBy('date').toArray()).map((p) => ({ date: p.date, width: p.width, height: p.height, addedAt: p.addedAt, data: toBase64(p.data) })) }
      : {}),
  };
  const check = BackupSchema.safeParse(file);
  if (!check.success) throw new BackupError(`Your data has a value that couldn't be restored (${describe(check.error.issues[0])}). Fix it in Settings first.`);
  return { text: JSON.stringify(file, null, 2), exportedAt, finishedCount: sessions.filter((s) => s.status === 'finished').length };
}

/** Record that a built export was actually saved (resets the backup reminder). */
export async function markExported(db: GslpDb, built: BuiltExport): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    if (meta) await db.meta.put({ ...meta, lastExportAt: built.exportedAt, finishedAtLastExport: built.finishedCount });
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
  await db.transaction('rw', [...tables, db.photos], async () => {
    // An old (v1) backup has no food or bodyweight data: keep what's on the phone rather than wiping it.
    const keepProfile = data.schemaVersion === 1 ? (await getMeta(db))?.profile : undefined;
    const toClear = data.schemaVersion === 1 ? [db.meta, db.sessions, db.overrides] : tables;
    await Promise.all(toClear.map((tb) => tb.clear()));
    await db.meta.put({
      ...(keepProfile ? { profile: keepProfile } : {}),
      id: 'meta', settings: data.settings as Settings, lastExportAt: data.exportedAt,
      finishedAtLastExport: data.sessions.filter((s) => s.status === 'finished').length,
      ...(data.schemaVersion !== 1 && data.profile ? { profile: data.profile as Profile } : {}),
      plan: data.schemaVersion === 3 ? (data.plan as PlanConfig) : defaultPlan(),
    });
    await db.sessions.bulkPut(data.sessions as Session[]);
    await db.overrides.bulkPut(data.overrides);
    if (data.schemaVersion !== 1) {
      await db.weights.bulkPut(data.weights);
      await db.foods.bulkPut(data.foods as Food[]);
      await db.diary.bulkPut(data.diary as DiaryEntry[]);
      await db.savedMeals.bulkPut(data.savedMeals as SavedMeal[]);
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
