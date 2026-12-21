import { defaultPlan, recipeFood, type Recipe, type DiaryEntry, type ExerciseLog, type Food, type Meal, type Override, type PlanConfig, type Profile, type SavedMeal, type Session, type Settings, type WeighIn } from '../engine';
import type { GslpDb, Meta, NewPhoto } from './db';
import { FoodSchema, RecipeSchema, DiaryEntrySchema, PlanSchema, ProfileSchema, SavedMealSchema, SettingsSchema, WeighInSchema } from './schema';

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

export class DataError extends Error {
  constructor(message: string) { super(message); this.name = 'DataError'; }
}

function check<T>(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, v: T, what: string): T {
  const r = schema.safeParse(v);
  if (!r.success) {
    const i = r.error!.issues[0];
    throw new DataError(`Invalid ${what}: ${i.path.map(String).join('.') || 'value'} — ${i.message}`);
  }
  return v;
}

export async function logWeight(db: GslpDb, date: string, kg: number): Promise<void> {
  await db.weights.put(check(WeighInSchema, { date, kg }, 'weight'));
}
/** Deletes a weigh-in and its photo. */
export async function deleteWeight(db: GslpDb, date: string): Promise<void> {
  await db.transaction('rw', db.weights, db.photos, async () => {
    await db.weights.delete(date);
    await db.photos.delete(date);
  });
}

export async function savePhoto(db: GslpDb, date: string, photo: NewPhoto): Promise<void> {
  await db.transaction('rw', db.weights, db.photos, async () => {
    if (!(await db.weights.get(date))) throw new DataError('A photo needs a weigh-in on the same day.');
    await db.photos.put({ ...photo, date, addedAt: new Date().toISOString() });
  });
}
export const deletePhoto = (db: GslpDb, date: string): Promise<void> => db.photos.delete(date);

/** Save a day's weight and its photo together: a photo replaces, null removes, undefined keeps the existing one. */
export async function logWeightWithPhoto(db: GslpDb, date: string, kg: number, photo: NewPhoto | null | undefined): Promise<void> {
  check(WeighInSchema, { date, kg }, 'weight');
  await db.transaction('rw', db.weights, db.photos, async () => {
    await db.weights.put({ date, kg });
    if (photo === null) await db.photos.delete(date);
    else if (photo) await db.photos.put({ ...photo, date, addedAt: new Date().toISOString() });
  });
}

export async function saveProfile(db: GslpDb, profile: Profile): Promise<void> {
  check(ProfileSchema, profile, 'profile');
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    if (!meta) throw new DataError('Set your starting weights first.');
    await db.meta.put({ ...meta, profile });
  });
}

export async function putFood(db: GslpDb, f: Food): Promise<void> { await db.foods.put(check(FoodSchema, f, 'food')); }
/** Deletes a food; if it's a recipe's food, the recipe goes too. */
export async function deleteFood(db: GslpDb, id: string): Promise<void> {
  await db.transaction('rw', db.foods, db.recipes, async () => {
    await db.foods.delete(id);
    await db.recipes.filter((x) => x.foodId === id).delete();
  });
}

/** Saves a recipe and the per-100 g food it logs through, together. Logged entries are never changed. */
export async function saveRecipe(db: GslpDb, recipe: Recipe, now: string): Promise<void> {
  const r = check(RecipeSchema, { ...recipe, name: recipe.name.trim(), updatedAt: now }, 'recipe') as Recipe;
  const food = check(FoodSchema, recipeFood(r, now), 'food');
  await db.transaction('rw', db.foods, db.recipes, async () => {
    await db.recipes.put(r);
    await db.foods.put(food);
  });
}

export async function deleteRecipe(db: GslpDb, id: string): Promise<void> {
  await db.transaction('rw', db.foods, db.recipes, async () => {
    const r = await db.recipes.get(id);
    await db.recipes.delete(id);
    if (r) await db.foods.delete(r.foodId);
  });
}
export const findFoodByBarcode = (db: GslpDb, code: string): Promise<Food | undefined> =>
  db.foods.where('barcode').equals(code).first();

export async function addEntries(db: GslpDb, entries: DiaryEntry[]): Promise<void> {
  entries.forEach((e) => check(DiaryEntrySchema, e, 'diary entry'));
  await db.diary.bulkPut(entries);
}
export async function putDiaryEntry(db: GslpDb, e: DiaryEntry): Promise<void> {
  await db.diary.put(check(DiaryEntrySchema, e, 'diary entry'));
}
export const deleteDiaryEntry = (db: GslpDb, id: string): Promise<void> => db.diary.delete(id);

export async function putSavedMeal(db: GslpDb, m: SavedMeal): Promise<void> {
  await db.savedMeals.put(check(SavedMealSchema, m, 'saved meal'));
}
export const deleteSavedMeal = (db: GslpDb, id: string): Promise<void> => db.savedMeals.delete(id);

/** Add every item of a saved meal to a day's meal, keeping each item's nutrition snapshot. */
export async function addSavedMeal(db: GslpDb, m: SavedMeal, date: string, meal: Meal, newId: () => string, now: string): Promise<void> {
  await addEntries(db, m.items.map((item) => ({ ...item, id: newId(), date, meal, createdAt: now })));
}

/** Copy one meal's entries to another day (same meal), as new entries with the same snapshots. */
/** Copies keep their order: each gets a createdAt 1 ms after the one before. */
const stamped = (now: string, i: number) => new Date(Date.parse(now) + i).toISOString();

export async function copyMeal(db: GslpDb, fromDate: string, meal: Meal, toDate: string, newId: () => string, now: string,
  opts: { onlyIfEmpty?: boolean } = {}): Promise<void> {
  await db.transaction('rw', db.diary, async () => {
    // "Copy yesterday's …" only fills an empty meal, so a double tap can't log it twice.
    if (opts.onlyIfEmpty && (await db.diary.where('date').equals(toDate).toArray()).some((e) => e.meal === meal)) return;
    const src = (await db.diary.where('date').equals(fromDate).toArray()).filter((e) => e.meal === meal)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    await db.diary.bulkPut(src.map((e, i) => ({ ...e, id: newId(), date: toDate, createdAt: Number.isNaN(Date.parse(now)) ? now : stamped(now, i) })));
  });
}

/** Every entry of one day, copied to an empty day with new ids (a day that has food is left alone). */
export async function copyDay(db: GslpDb, fromDate: string, toDate: string, newId: () => string, now: string): Promise<void> {
  await db.transaction('rw', db.diary, async () => {
    if ((await db.diary.where('date').equals(toDate).count()) > 0) return;
    const src = (await db.diary.where('date').equals(fromDate).toArray())
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    await db.diary.bulkPut(src.map((e, i) => ({ ...e, id: newId(), date: toDate, createdAt: Number.isNaN(Date.parse(now)) ? now : stamped(now, i) })));
  });
}

export async function getPlan(db: GslpDb): Promise<PlanConfig> {
  return (await getMeta(db))?.plan ?? defaultPlan();
}

export async function setWeeklyTarget(db: GslpDb, n: number): Promise<void> {
  if (!Number.isInteger(n) || n < 1 || n > 7) throw new DataError('Workouts per week must be 1 to 7.');
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    if (!meta) throw new DataError('Finish setting up first.');
    await db.meta.put({ ...meta, weeklyTarget: n });
  });
}

export async function savePlan(db: GslpDb, plan: PlanConfig): Promise<void> {
  check(PlanSchema, plan, 'plan');
  await db.transaction('rw', db.meta, async () => {
    const meta = await getMeta(db);
    if (!meta) throw new DataError('Finish setting up first.');
    await db.meta.put({ ...meta, plan });
  });
}

export interface SetupData { settings: Settings; plan: PlanConfig; profile: Profile; weighIn: WeighIn }

/** Save everything the setup flow collected, all or nothing. */
export async function completeSetup(db: GslpDb, d: SetupData): Promise<void> {
  check(SettingsSchema, d.settings, 'settings');
  check(PlanSchema, d.plan, 'plan');
  check(ProfileSchema, d.profile, 'profile');
  check(WeighInSchema, d.weighIn, 'weight');
  await db.transaction('rw', db.meta, db.weights, async () => {
    const meta = await getMeta(db);
    await db.meta.put({ ...(meta ?? { lastExportAt: null, finishedAtLastExport: 0 }), id: 'meta', settings: d.settings, plan: d.plan, profile: d.profile });
    await db.weights.put(d.weighIn);
  });
}
