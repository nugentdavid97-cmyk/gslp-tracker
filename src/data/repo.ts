import type { ExerciseLog, Override, Session, Settings } from '../engine';
import type { GslpDb, Meta } from './db';
import { SettingsSchema } from './schema';

export class SettingsError extends Error {
  constructor(message: string) { super(message); this.name = 'SettingsError'; }
}

export const getMeta = (db: GslpDb): Promise<Meta | undefined> => db.meta.get('meta');

/** Save settings; refuses values a backup of them could not restore. */
export async function saveSettings(db: GslpDb, settings: Settings): Promise<void> {
  const check = SettingsSchema.safeParse(settings);
  if (!check.success) {
    const i = check.error.issues[0];
    throw new SettingsError(`Invalid setting: ${i.path.map(String).join('.')} — ${i.message}`);
  }
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    await db.meta.put(meta ? { ...meta, settings } : { id: 'meta', settings, lastExportAt: null, finishedAtLastExport: 0 });
  });
}

export const putSession = async (db: GslpDb, s: Session): Promise<void> => { await db.sessions.put(s); };
export const deleteSession = (db: GslpDb, id: string): Promise<void> => db.sessions.delete(id);
export const getInProgress = (db: GslpDb): Promise<Session | undefined> =>
  db.sessions.where('status').equals('in_progress').first();
export const addOverride = async (db: GslpDb, o: Override): Promise<void> => { await db.overrides.put(o); };

/** Return the in-progress session, creating one with build() only if there is none (atomic). */
export function startSession(db: GslpDb, build: () => Session): Promise<Session> {
  return db.transaction('rw', db.sessions, async () => {
    const existing = await getInProgress(db);
    if (existing) return existing;
    const s = build();
    await db.sessions.put(s);
    return s;
  });
}

/** Change one exercise in a session, reading the latest stored copy (no lost updates). */
export function updateEntry(db: GslpDb, id: string, index: number, fn: (e: ExerciseLog) => ExerciseLog): Promise<void> {
  return db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id);
    if (!s) return;
    await db.sessions.put({ ...s, entries: s.entries.map((e, i) => (i === index ? fn(e) : e)) });
  });
}

export async function finishSession(db: GslpDb, id: string, at: string): Promise<void> {
  await db.sessions.update(id, { status: 'finished', finishedAt: at });
}

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
