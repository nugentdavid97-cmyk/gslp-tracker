import type { Settings } from '../engine';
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

/** Build the backup file without recording anything. Refuses to build a file that could not be restored. */
export async function buildExport(db: GslpDb): Promise<BuiltExport> {
  const meta = await getMeta(db);
  if (!meta) throw new BackupError('Nothing to export yet — set your starting weights first.');
  const sessions = await db.sessions.orderBy('startedAt').toArray();
  const overrides = await db.overrides.orderBy('at').toArray();
  const exportedAt = new Date().toISOString();
  const file = { app: 'gslp-tracker', schemaVersion: 1, exportedAt, settings: meta.settings, sessions, overrides };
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
  await db.transaction('rw', db.meta, db.sessions, db.overrides, async () => {
    await Promise.all([db.meta.clear(), db.sessions.clear(), db.overrides.clear()]);
    await db.meta.put({
      id: 'meta', settings: data.settings as Settings, lastExportAt: data.exportedAt,
      finishedAtLastExport: data.sessions.filter((s) => s.status === 'finished').length,
    });
    await db.sessions.bulkPut(data.sessions);
    await db.overrides.bulkPut(data.overrides);
  });
}
