import type { Override, Session, Settings } from '../engine';
import type { GslpDb, Meta } from './db';

export const getMeta = (db: GslpDb): Promise<Meta | undefined> => db.meta.get('meta');

export async function saveSettings(db: GslpDb, settings: Settings): Promise<void> {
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

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
