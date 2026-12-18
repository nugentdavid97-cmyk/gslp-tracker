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

export interface SetLog { targetReps: number; reps: number | null; amrap: boolean }
export interface ExerciseLog { exerciseId: ExerciseId; weightKg: number; sets: SetLog[] }

export interface Session {
  id: string;
  templateId: TemplateId;
  slot: number; // 0..5
  startedAt: string; // ISO
  finishedAt: string | null;
  status: 'in_progress' | 'finished';
  entries: ExerciseLog[];
}

export interface Override { id: string; exerciseId: ExerciseId; weightKg: number; at: string; note?: string }
