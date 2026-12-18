import { z } from 'zod';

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

export const SettingsSchema = z.object({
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
  settings: SettingsSchema,
  sessions: z.array(session),
  overrides: z.array(override),
});
export type BackupFile = z.infer<typeof BackupSchema>;
