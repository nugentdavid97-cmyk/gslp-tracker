import { db } from '../data/db';
import { saveSettings } from '../data/repo';
import { defaultSettings, type ExerciseId, type Settings } from '../engine';

export async function resetDb(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
}

export async function seedSettings(starts: Partial<Record<ExerciseId, number>> = {}): Promise<Settings> {
  const s = defaultSettings();
  const all: Partial<Record<ExerciseId, number>> = { bench: 60, squat: 100, row: 50, ohp: 40, pulldown: 40, deadlift: 120, inclineCurl: 12, hammerCurl: 14, ...starts };
  for (const [id, kg] of Object.entries(all)) s.exercises[id as ExerciseId].startKg = kg;
  await saveSettings(db, s);
  return s;
}
