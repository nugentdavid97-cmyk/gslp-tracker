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

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const grams = z.number().finite().nonnegative();
const maybe = grams.nullable();

export const WeighInSchema = z.object({ date: day, kg: z.number().finite().min(20).max(400) });

export const ProfileSchema = z.object({
  sex: z.enum(['male', 'female']).optional(),
  dob: day.optional(),
  heightCm: z.number().finite().min(100).max(250).optional(),
  activity: z.enum(['sedentary', 'light', 'moderate', 'very']).optional(),
  rateKgPerWeek: z.number().min(0).max(1),
  proteinPerKg: z.number().min(0).max(4),
});

export const FoodSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), brand: z.string().optional(), barcode: z.string().optional(),
  basis: z.enum(['per100g', 'perServing']), kcal: grams, protein: grams, carbs: maybe, fat: maybe,
  servingG: z.number().finite().positive().optional(), servingLabel: z.string().optional(),
  source: z.enum(['custom', 'off']), updatedAt: z.string(),
});

const amount = z.object({ grams: grams.optional(), servings: grams.optional() });
const perUnit = z.object({ kcal: grams, protein: grams, carbs: maybe, fat: maybe });
const mealItem = z.object({
  per: perUnit.optional(),
  name: z.string(), brand: z.string().optional(), foodId: z.string().optional(), amount,
  kcal: grams, protein: grams, carbs: maybe, fat: maybe,
});
export const DiaryEntrySchema = mealItem.extend({
  id: z.string().min(1), date: day, meal: z.enum(['breakfast', 'lunch', 'dinner', 'snacks']), createdAt: z.string(),
});
export const SavedMealSchema = z.object({ id: z.string().min(1), name: z.string().min(1), items: z.array(mealItem) });

const common = { app: z.literal('gslp-tracker'), exportedAt: z.string(), settings: SettingsSchema, sessions: z.array(session), overrides: z.array(override) };
const BackupV1 = z.object({ ...common, schemaVersion: z.literal(1) });
const BackupV2 = z.object({
  ...common, schemaVersion: z.literal(2), profile: ProfileSchema.optional(),
  weights: z.array(WeighInSchema), foods: z.array(FoodSchema), diary: z.array(DiaryEntrySchema), savedMeals: z.array(SavedMealSchema),
});
export const BackupSchema = z.discriminatedUnion('schemaVersion', [BackupV1, BackupV2]);
export type BackupFile = z.infer<typeof BackupSchema>;
