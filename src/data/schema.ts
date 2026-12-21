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

const sets = z.array(z.object({
  targetReps: z.number().int().positive(), reps: z.number().int().nonnegative().nullable(), amrap: z.boolean(), weightKg: kg.optional(),
}));
const sessionBase = { id: z.string().min(1), startedAt: z.string(), finishedAt: z.string().nullable(), status: z.enum(['in_progress', 'finished']) };
const gslpSession = z.object({
  ...sessionBase,
  kind: z.undefined().optional(),
  templateId: z.enum(['A1', 'B1', 'A2', 'B2']),
  slot: z.number().int().min(0).max(5),
  entries: z.array(z.object({ exerciseId, weightKg: kg, sets })),
});
const liftId = z.string().min(1).max(60);
const customSession = z.object({
  ...sessionBase,
  kind: z.literal('custom'),
  workoutId: z.string().min(1),
  workoutName: z.string(),
  entries: z.array(z.object({ exerciseId: liftId, weightKg: kg, sets })),
});
const session = z.union([customSession, gslpSession]);

const liftEquipment = z.enum(['barbell', 'dumbbells', 'machine', 'bodyweight']);
const label = z.string().trim().min(1).max(40);
export const PlanSchema = z.object({
  mode: z.enum(['gslp', 'custom']),
  exercises: z.array(z.object({ id: liftId, name: label, equipment: liftEquipment })),
  workouts: z.array(z.object({
    id: z.string().min(1), name: label,
    items: z.array(z.object({
      exerciseId: liftId, sets: z.number().int().min(1).max(10), reps: z.number().int().min(1).max(50), restSec: z.number().int().min(0).max(600),
    })),
  })),
});

const override = z.object({ id: z.string().min(1), exerciseId, weightKg: kg, at: z.string(), note: z.string().optional() });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const grams = z.number().finite().nonnegative();
const maybe = grams.nullable();

export const WeighInSchema = z.object({ date: day, kg: z.number().finite().min(20).max(400) });

export const ProfileSchema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  theme: z.enum(['red', 'orange', 'green', 'teal', 'blue', 'purple']).optional(),
  bodyweightUnit: z.enum(['kg', 'st']).optional(),
  showPhotos: z.boolean().optional(),
  sex: z.enum(['male', 'female']).optional(),
  dob: day.optional(),
  heightCm: z.number().finite().min(100).max(250).optional(),
  activity: z.enum(['sedentary', 'light', 'moderate', 'very']).optional(),
  rateKgPerWeek: z.number().min(0).max(1),
  proteinPerKg: z.number().min(0).max(4),
  kcalTarget: z.object({ kcal: z.number().int().min(500).max(10000), on: day, rate: z.number().min(0).max(1) }).optional(),
  adaptSeenOn: day.optional(),
});

export const FoodSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), brand: z.string().optional(), barcode: z.string().optional(),
  basis: z.enum(['per100g', 'perServing']), kcal: grams, protein: grams, carbs: maybe, fat: maybe,
  servingG: z.number().finite().positive().optional(), servingLabel: z.string().optional(),
  prepared: z.object({ kcal: grams, protein: grams, carbs: maybe, fat: maybe }).optional(),
  source: z.enum(['custom', 'off', 'recipe']), recipeId: z.string().optional(), updatedAt: z.string(),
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
export const RecipeSchema = z.object({
  id: z.string().min(1), name: z.string().trim().min(1).max(60), items: z.array(mealItem).min(1),
  cookedG: z.number().finite().min(1).max(20000), foodId: z.string().min(1), updatedAt: z.string(),
});

const common = { app: z.literal('gslp-tracker'), exportedAt: z.string(), settings: SettingsSchema, sessions: z.array(session), overrides: z.array(override) };
const BackupV1 = z.object({ ...common, schemaVersion: z.literal(1) });
const nutrition = {
  profile: ProfileSchema.optional(),
  weights: z.array(WeighInSchema), foods: z.array(FoodSchema), diary: z.array(DiaryEntrySchema), savedMeals: z.array(SavedMealSchema),
};
const BackupV2 = z.object({ ...common, ...nutrition, schemaVersion: z.literal(2) });
/** Largest photo accepted from a backup (decoded). Photos the app makes are ~200 KB. */
export const MAX_PHOTO_BYTES = 2_000_000;
export const PhotoBackupSchema = z.object({
  date: day, width: z.number().int().min(1).max(10000), height: z.number().int().min(1).max(10000), addedAt: z.string(),
  // base64 JPEG: starts "/9j/" (bytes FF D8 FF); 4 base64 characters hold 3 bytes.
  data: z.string().regex(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/, 'must be a JPEG').refine((s) => s.length * 0.75 <= MAX_PHOTO_BYTES, 'photo too large'),
});
const BackupV3 = z.object({ ...common, ...nutrition, schemaVersion: z.literal(3), plan: PlanSchema, photos: z.array(PhotoBackupSchema).optional(), recipes: z.array(RecipeSchema).optional(), weeklyTarget: z.number().int().min(1).max(7).optional() });
export const BackupSchema = z.discriminatedUnion('schemaVersion', [BackupV1, BackupV2, BackupV3]);
export type BackupFile = z.infer<typeof BackupSchema>;
