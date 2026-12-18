import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db, type Meta } from '../data/db';
import {
  dayTotals, defaultPlan, defaultProfile, deriveState, latestTrendKg, nextSlot, targets, trendSeries,
  type DayTotals, type DiaryEntry, type Override, type PlanConfig, type Profile, type Session, type Settings, type Targets, type TrendPoint,
} from '../engine';
import { useToday } from './useToday';

export interface AppData {
  ready: boolean;
  meta: Meta | undefined;
  settings: Settings | null;
  sessions: Session[];
  overrides: Override[];
  derived: ReturnType<typeof deriveState> | null;
  nextSlot: number;
  inProgress: Session | undefined;
  today: string;
  profile: Profile;
  plan: PlanConfig;
  weights: TrendPoint[];
  trendKg: number | null;
  targets: Targets | null;
  todayEntries: DiaryEntry[];
  todayTotals: DayTotals;
}

export function useAppData(): AppData {
  const today = useToday();
  const raw = useLiveQuery(async () => ({
    meta: await db.meta.get('meta'),
    sessions: await db.sessions.orderBy('startedAt').toArray(),
    overrides: await db.overrides.orderBy('at').toArray(),
    weights: await db.weights.orderBy('date').toArray(),
    todayEntries: await db.diary.where('date').equals(today).toArray(),
  }), [today]);
  return useMemo(() => {
    const sessions = raw?.sessions ?? [];
    const overrides = raw?.overrides ?? [];
    const settings = raw?.meta?.settings ?? null;
    const profile = raw?.meta?.profile ?? defaultProfile();
    const weights = trendSeries(raw?.weights ?? []);
    const trendKg = latestTrendKg(raw?.weights ?? []);
    const todayEntries = raw?.todayEntries ?? [];
    return {
      ready: raw !== undefined,
      meta: raw?.meta,
      settings,
      sessions,
      overrides,
      derived: settings ? deriveState(settings, sessions, overrides) : null,
      nextSlot: nextSlot(sessions),
      inProgress: sessions.find((s) => s.status === 'in_progress'),
      today,
      profile,
      plan: raw?.meta?.plan ?? defaultPlan(),
      weights,
      trendKg,
      targets: targets(profile, trendKg, today),
      todayEntries,
      todayTotals: dayTotals(todayEntries),
    };
  }, [raw, today]);
}
