import Dexie, { type Table } from 'dexie';
import type { DiaryEntry, Food, Override, PlanConfig, Profile, Recipe, SavedMeal, Session, Settings, WeighIn } from '../engine';

export interface Meta {
  id: 'meta';
  settings: Settings;
  lastExportAt: string | null;
  finishedAtLastExport: number;
  profile?: Profile;
  plan?: PlanConfig;
  /** Workouts per week the streak counts toward (default 3). */
  weeklyTarget?: number;
  /** When the last backup that included photos was made (for the photo backup reminder). */
  photosExportedAt?: string;
}

/** A progress photo, keyed by its weigh-in date. Image bytes are kept as an ArrayBuffer (more reliable than Blob in iOS IndexedDB). */
export interface Photo { date: string; data: ArrayBuffer; type: string; width: number; height: number; addedAt: string }
export type NewPhoto = Omit<Photo, 'date' | 'addedAt'>;

export class GslpDb extends Dexie {
  photos!: Table<Photo, string>;
  recipes!: Table<Recipe, string>;
  meta!: Table<Meta, string>;
  sessions!: Table<Session, string>;
  overrides!: Table<Override, string>;
  weights!: Table<WeighIn, string>;
  foods!: Table<Food, string>;
  diary!: Table<DiaryEntry, string>;
  savedMeals!: Table<SavedMeal, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({ meta: 'id', sessions: 'id, startedAt, status', overrides: 'id, at' });
    // v2 only adds stores; v1 data is untouched.
    this.version(2).stores({ weights: 'date', foods: 'id, barcode, name', diary: 'id, date', savedMeals: 'id' });
    // v3 only adds the photos store.
    this.version(3).stores({ photos: 'date' });
    // v4 adds recipes and indexes photos by when they were added (for the backup reminder).
    this.version(4).stores({ photos: 'date, addedAt', recipes: 'id' });
  }
}

export const createDb = (name: string): GslpDb => new GslpDb(name);
export const db = createDb('gslp-tracker');
