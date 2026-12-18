import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db, type Meta } from '../data/db';
import { deriveState, nextSlot, type Override, type Session, type Settings } from '../engine';

export interface AppData {
  ready: boolean;
  meta: Meta | undefined;
  settings: Settings | null;
  sessions: Session[];
  overrides: Override[];
  derived: ReturnType<typeof deriveState> | null;
  nextSlot: number;
  inProgress: Session | undefined;
}

export function useAppData(): AppData {
  const raw = useLiveQuery(async () => ({
    meta: await db.meta.get('meta'),
    sessions: await db.sessions.orderBy('startedAt').toArray(),
    overrides: await db.overrides.orderBy('at').toArray(),
  }));
  return useMemo(() => {
    const sessions = raw?.sessions ?? [];
    const overrides = raw?.overrides ?? [];
    const settings = raw?.meta?.settings ?? null;
    return {
      ready: raw !== undefined,
      meta: raw?.meta,
      settings,
      sessions,
      overrides,
      derived: settings ? deriveState(settings, sessions, overrides) : null,
      nextSlot: nextSlot(sessions),
      inProgress: sessions.find((s) => s.status === 'in_progress'),
    };
  }, [raw]);
}
