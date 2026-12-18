import { toG, toKg } from './grams';
import type {
  Equipment, EquipmentId, ExerciseId, ExerciseKind, ExerciseSettings, Session, Settings, TemplateId,
} from './types';
import { isGslp } from './types';
import { loadableWeights, rangeKg } from './weights';

export interface ExerciseDef {
  name: string; kind: ExerciseKind; sets: number; targetReps: number; lastSetAmrap: boolean; perDumbbell: boolean;
}

const main = (name: string, sets = 3): ExerciseDef =>
  ({ name, kind: 'main', sets, targetReps: 5, lastSetAmrap: true, perDumbbell: false });
const acc = (name: string, perDumbbell = false): ExerciseDef =>
  ({ name, kind: 'accessory', sets: 2, targetReps: 10, lastSetAmrap: false, perDumbbell });

export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  bench: main('Bench press'),
  ohp: main('Overhead press'),
  row: main('Barbell row'),
  pulldown: main('Lat pulldown'),
  squat: main('Squat'),
  deadlift: main('Deadlift', 1),
  inclineCurl: acc('Incline dumbbell curl', true),
  hammerCurl: acc('Hammer curl', true),
  pushdown: acc('Cable tricep pushdown'),
  ohExtension: acc('Overhead cable extension'),
};

export const EXERCISE_IDS = Object.keys(EXERCISES) as ExerciseId[];

/** Accessory rep range ceiling: both sets at this many reps triggers an increase. */
export const ACCESSORY_TOP_REPS = 12;

export const TEMPLATES: Record<TemplateId, ExerciseId[]> = {
  A1: ['bench', 'row', 'squat', 'inclineCurl', 'pushdown'],
  B1: ['ohp', 'pulldown', 'deadlift', 'hammerCurl', 'ohExtension'],
  A2: ['ohp', 'pulldown', 'squat', 'inclineCurl', 'pushdown'],
  B2: ['bench', 'row', 'deadlift', 'hammerCurl', 'ohExtension'],
};

export const ROTATION: TemplateId[] = ['A1', 'B1', 'A1', 'A2', 'B2', 'A2'];
const DAYS = ['Mon', 'Wed', 'Fri'] as const;

export function slotInfo(slot: number): { templateId: TemplateId; week: 1 | 2; day: 'Mon' | 'Wed' | 'Fri' } {
  return { templateId: ROTATION[slot], week: slot < 3 ? 1 : 2, day: DAYS[slot % 3] };
}

export function nextSlot(sessions: Session[]): number {
  const finished = sessions.filter(isGslp).filter((s) => s.status === 'finished');
  if (finished.length === 0) return 0;
  const last = finished.reduce((a, b) => (b.startedAt > a.startedAt || (b.startedAt === a.startedAt && b.id > a.id) ? b : a));
  return (last.slot + 1) % ROTATION.length;
}

const EQUIPMENT_FOR: Record<ExerciseId, EquipmentId> = {
  bench: 'barbell', ohp: 'barbell', row: 'barbell', squat: 'barbell', deadlift: 'barbell',
  pulldown: 'pulldownStack', inclineCurl: 'dumbbells', hammerCurl: 'dumbbells',
  pushdown: 'cableStack', ohExtension: 'cableStack',
};

const REST: Record<ExerciseId, number> = {
  squat: 240, deadlift: 240, bench: 150, ohp: 150, row: 150, pulldown: 150,
  inclineCurl: 90, hammerCurl: 90, pushdown: 90, ohExtension: 90,
};

/** Smallest gap between neighbouring loadable weights. */
export function smallestStepKg(eq: Equipment): number {
  const w = loadableWeights(eq).map(toG);
  let step = Infinity;
  for (let i = 1; i < w.length; i++) step = Math.min(step, w[i] - w[i - 1]);
  return Number.isFinite(step) ? toKg(step) : 0;
}

export function defaultSettings(): Settings {
  const equipment: Record<EquipmentId, Equipment> = {
    barbell: { kind: 'barbell', barKg: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, pairs: 2 })) },
    pulldownStack: { kind: 'fixed', weightsKg: rangeKg(5, 120, 5) },
    cableStack: { kind: 'fixed', weightsKg: rangeKg(2.5, 50, 2.5) },
    dumbbells: { kind: 'fixed', weightsKg: rangeKg(2, 50, 2) },
  };
  const exercises = {} as Record<ExerciseId, ExerciseSettings>;
  for (const id of EXERCISE_IDS) {
    const equipmentId = EQUIPMENT_FOR[id];
    const eq = equipment[equipmentId];
    exercises[id] = {
      equipmentId,
      startKg: eq.kind === 'barbell' ? eq.barKg : loadableWeights(eq)[0],
      incrementKg: smallestStepKg(eq),
      sessionsPerIncrease: 1,
      restSec: REST[id],
      enabled: true,
    };
  }
  return applyPreset({ schemaVersion: 1, deloadPct: 0.1, equipment, exercises }, 'standard');
}

/** 2 × the smallest plate, if that is lighter than the 2.5 kg standard jump. */
export function microIncrementKg(eq: Equipment): number | null {
  if (eq.kind !== 'barbell' || eq.plates.length === 0) return null;
  const smallest = Math.min(...eq.plates.filter((p) => p.pairs > 0).map((p) => toG(p.kg)));
  return smallest * 2 < 2500 ? toKg(smallest * 2) : null;
}

const UPPER: ExerciseId[] = ['bench', 'ohp', 'row'];
const LOWER: ExerciseId[] = ['squat', 'deadlift'];

export function applyPreset(s: Settings, preset: 'standard' | 'micro'): Settings {
  const micro = microIncrementKg(s.equipment.barbell);
  if (preset === 'micro' && micro === null) throw new Error('Microloading needs plates under 1.25 kg');
  const exercises = { ...s.exercises };
  for (const id of UPPER) {
    exercises[id] = preset === 'micro'
      ? { ...exercises[id], incrementKg: micro as number, sessionsPerIncrease: 1 }
      : { ...exercises[id], incrementKg: 2.5, sessionsPerIncrease: 2 };
  }
  for (const id of LOWER) exercises[id] = { ...exercises[id], incrementKg: 2.5, sessionsPerIncrease: 1 };
  exercises.pulldown = {
    ...exercises.pulldown,
    incrementKg: smallestStepKg(s.equipment[exercises.pulldown.equipmentId]),
    sessionsPerIncrease: 2,
  };
  return { ...s, exercises };
}


/** Which preset the settings currently match, if any. */
export function currentPreset(s: Settings): 'standard' | 'micro' | 'custom' {
  const ids: ExerciseId[] = [...UPPER, ...LOWER, 'pulldown'];
  for (const p of ['standard', 'micro'] as const) {
    let applied: Settings;
    try { applied = applyPreset(s, p); } catch { continue; }
    if (ids.every((id) => s.exercises[id].incrementKg === applied.exercises[id].incrementKg
      && s.exercises[id].sessionsPerIncrease === applied.exercises[id].sessionsPerIncrease)) return p;
  }
  return 'custom';
}
