import { z } from 'zod';
import type { Settings } from '../engine';
import type { GslpDb } from './db';
import { getMeta } from './repo';

export class BackupError extends Error {
  constructor(message: string) { super(message); this.name = 'BackupError'; }
}

const exerciseId = z.enum(['bench', 'ohp', 'row', 'pulldown', 'squat', 'deadlift', 'inclineCurl', 'hammerCurl', 'pushdown', 'ohExtension']);
const equipmentId = z.enum(['barbell', 'pulldownStack', 'cableStack', 'dumbbells']);
const kg = z.number().finite().nonnegative();

const equipment = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('barbell'), barKg: kg, plates: z.array(z.object({ kg: kg.positive(), pairs: z.number().int().nonnegative() })) }),
  z.object({ kind: z.literal('fixed'), weightsKg: z.array(kg).min(1) }),
]);

const exerciseSettings = z.object({
  equipmentId, startKg: kg, incrementKg: kg,
  sessionsPerIncrease: z.number().int().positive(), restSec: z.number().int().nonnegative(), enabled: z.boolean(),
});

const settings = z.object({
  schemaVersion: z.literal(1),
  deloadPct: z.number().min(0).max(0.5),
  equipment: z.record(equipmentId, equipment),
  exercises: z.record(exerciseId, exerciseSettings),
});

const session = z.object({
  id: z.string().min(1),
  templateId: z.enum(['A1', 'B1', 'A2', 'B2']),
  slot: z.number().int().min(0).max(5),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  status: z.enum(['in_progress', 'finished']),
  entries: z.array(z.object({
    exerciseId, weightKg: kg,
    sets: z.array(z.object({ targetReps: z.number().int().positive(), reps: z.number().int().nonnegative().nullable(), amrap: z.boolean() })),
  })),
});

const override = z.object({ id: z.string().min(1), exerciseId, weightKg: kg, at: z.string(), note: z.string().optional() });

export const BackupSchema = z.object({
  app: z.literal('gslp-tracker'),
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  settings,
  sessions: z.array(session),
  overrides: z.array(override),
});
export type BackupFile = z.infer<typeof BackupSchema>;

export async function exportData(db: GslpDb): Promise<string> {
  return db.transaction('rw', db.meta, db.sessions, db.overrides, async () => {
    const meta = await getMeta(db);
    if (!meta) throw new BackupError('Nothing to export yet — set your starting weights first.');
    const sessions = await db.sessions.orderBy('startedAt').toArray();
    const overrides = await db.overrides.orderBy('at').toArray();
    const exportedAt = new Date().toISOString();
    const file: BackupFile = { app: 'gslp-tracker', schemaVersion: 1, exportedAt, settings: meta.settings, sessions, overrides };
    await db.meta.put({ ...meta, lastExportAt: exportedAt, finishedAtLastExport: sessions.filter((s) => s.status === 'finished').length });
    return JSON.stringify(file, null, 2);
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
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new BackupError(`That isn't a GSLP Tracker backup (${first.path.join('.') || 'file'}: ${first.message}).`);
  }
  const data = parsed.data;
  await db.transaction('rw', db.meta, db.sessions, db.overrides, async () => {
    await Promise.all([db.meta.clear(), db.sessions.clear(), db.overrides.clear()]);
    await db.meta.put({ id: 'meta', settings: data.settings as Settings, lastExportAt: data.exportedAt, finishedAtLastExport: data.sessions.filter((s) => s.status === 'finished').length });
    await db.sessions.bulkPut(data.sessions);
    await db.overrides.bulkPut(data.overrides);
  });
}
