export type ExerciseId =
  | 'bench' | 'ohp' | 'row' | 'pulldown' | 'squat' | 'deadlift'
  | 'inclineCurl' | 'hammerCurl' | 'pushdown' | 'ohExtension';
export type TemplateId = 'A1' | 'B1' | 'A2' | 'B2';
export type ExerciseKind = 'main' | 'accessory';

export type BarbellEquipment = { kind: 'barbell'; barKg: number; plates: { kg: number; pairs: number }[] };
export type FixedEquipment = { kind: 'fixed'; weightsKg: number[] };
export type Equipment = BarbellEquipment | FixedEquipment;
export type EquipmentId = 'barbell' | 'pulldownStack' | 'cableStack' | 'dumbbells';

export interface ExerciseSettings {
  equipmentId: EquipmentId;
  startKg: number;
  incrementKg: number;
  sessionsPerIncrease: number;
  restSec: number;
  enabled: boolean;
}

export interface Settings {
  schemaVersion: 1;
  deloadPct: number;
  equipment: Record<EquipmentId, Equipment>;
  exercises: Record<ExerciseId, ExerciseSettings>;
}

/** A library exercise id (including the GSLP ExerciseIds) or 'c-<uuid>' for your own. */
export type LiftId = string;

/** weightKg is set per set in own-plan sessions (the weight can change mid-exercise). */
export interface SetLog { targetReps: number; reps: number | null; amrap: boolean; weightKg?: number }
/** In GSLP sessions exerciseId is always an ExerciseId. In own-plan sessions weightKg is the heaviest set logged. */
export interface ExerciseLog { exerciseId: LiftId; weightKg: number; sets: SetLog[] }

interface SessionBase {
  id: string;
  startedAt: string; // ISO
  finishedAt: string | null;
  status: 'in_progress' | 'finished';
  entries: ExerciseLog[];
}
export interface GslpSession extends SessionBase {
  kind?: undefined;
  templateId: TemplateId;
  slot: number; // 0..5
}
export interface CustomSession extends SessionBase {
  kind: 'custom';
  workoutId: string;
  workoutName: string; // snapshot: renaming a workout never rewrites history
}
export type Session = GslpSession | CustomSession;

/** GSLP sessions only ever log the GSLP exercises. */
export const gslpId = (id: LiftId) => id as ExerciseId;
export const isGslp = (s: Session): s is GslpSession => s.kind !== 'custom';

export interface Override { id: string; exerciseId: ExerciseId; weightKg: number; at: string; note?: string }

/** When a workout happened, for dates you see: when it was finished, or when it started if it's still going. */
export const workoutDate = (s: { startedAt: string; finishedAt: string | null }): string => s.finishedAt ?? s.startedAt;
