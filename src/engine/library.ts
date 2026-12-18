import { EXERCISES } from './programme';
import type { ExerciseId, LiftId, Settings } from './types';
import { loadableWeights } from './weights';

export type LiftEquipment = 'barbell' | 'dumbbells' | 'machine' | 'bodyweight';
export interface LibraryLift { id: LiftId; name: string; equipment: LiftEquipment }
export interface CustomExercise { id: LiftId; name: string; equipment: LiftEquipment }

const GSLP_EQUIPMENT: Record<ExerciseId, LiftEquipment> = {
  bench: 'barbell', ohp: 'barbell', row: 'barbell', squat: 'barbell', deadlift: 'barbell',
  pulldown: 'machine', pushdown: 'machine', ohExtension: 'machine',
  inclineCurl: 'dumbbells', hammerCurl: 'dumbbells',
};

const EXTRAS: [LiftId, string, LiftEquipment][] = [
  ['frontSquat', 'Front squat', 'barbell'],
  ['rdl', 'Romanian deadlift', 'barbell'],
  ['inclineBench', 'Incline bench press', 'barbell'],
  ['hipThrust', 'Hip thrust', 'barbell'],
  ['barbellCurl', 'Barbell curl', 'barbell'],
  ['dbBench', 'Dumbbell bench press', 'dumbbells'],
  ['dbShoulderPress', 'Dumbbell shoulder press', 'dumbbells'],
  ['dbRow', 'Dumbbell row', 'dumbbells'],
  ['lateralRaise', 'Lateral raise', 'dumbbells'],
  ['bicepCurl', 'Bicep curl', 'dumbbells'],
  ['lunge', 'Lunges', 'dumbbells'],
  ['skullCrusher', 'Skull crusher', 'dumbbells'],
  ['legPress', 'Leg press', 'machine'],
  ['legCurl', 'Leg curl', 'machine'],
  ['legExtension', 'Leg extension', 'machine'],
  ['cableRow', 'Seated cable row', 'machine'],
  ['facePull', 'Face pull', 'machine'],
  ['calfRaise', 'Calf raise', 'machine'],
  ['pullUp', 'Pull-up', 'bodyweight'],
  ['chinUp', 'Chin-up', 'bodyweight'],
  ['dip', 'Dip', 'bodyweight'],
  ['pushUp', 'Push-up', 'bodyweight'],
];

export const LIBRARY: LibraryLift[] = [
  ...(Object.keys(GSLP_EQUIPMENT) as ExerciseId[]).map((id) => ({ id, name: EXERCISES[id].name, equipment: GSLP_EQUIPMENT[id] })),
  ...EXTRAS.map(([id, name, equipment]) => ({ id, name, equipment })),
];
/** True for the GSLP programme's own exercises. */
export const isGslpLift = (id: LiftId): id is ExerciseId => id in EXERCISES;

const BY_ID = new Map(LIBRARY.map((l) => [l.id, l]));

function find(id: LiftId, plan: { exercises: CustomExercise[] }): LibraryLift | undefined {
  return BY_ID.get(id) ?? plan.exercises.find((e) => e.id === id);
}
export function liftName(id: LiftId, plan: { exercises: CustomExercise[] }): string {
  return find(id, plan)?.name ?? 'Removed exercise';
}
export function liftEquipment(id: LiftId, plan: { exercises: CustomExercise[] }): LiftEquipment {
  return find(id, plan)?.equipment ?? 'machine';
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The next weight up (dir 1) or down (dir -1) for an own-plan exercise. Never below 0. */
export function liftStep(eq: LiftEquipment, s: Settings, currentKg: number, dir: 1 | -1): number {
  if (eq === 'dumbbells') {
    const list = loadableWeights(s.equipment.dumbbells);
    if (dir === 1) return list.find((w) => w > currentKg + 1e-9) ?? list[list.length - 1];
    return [...list].reverse().find((w) => w < currentKg - 1e-9) ?? list[0];
  }
  let step = 2.5;
  if (eq === 'barbell') {
    const bar = s.equipment.barbell;
    const plates = bar.kind === 'barbell' ? bar.plates.filter((p) => p.pairs > 0).map((p) => p.kg) : [];
    if (plates.length) step = 2 * Math.min(...plates);
  }
  return Math.max(0, r2(currentKg + dir * step));
}
