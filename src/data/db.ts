import Dexie, { type Table } from 'dexie';
import type { DiaryEntry, Food, Override, PlanConfig, Profile, SavedMeal, Session, Settings, WeighIn } from '../engine';

export interface Meta {
  id: 'meta';
  settings: Settings;
  lastExportAt: string | null;
  finishedAtLastExport: number;
  profile?: Profile;
  plan?: PlanConfig;
}

export class GslpDb extends Dexie {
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
  }
}

export const createDb = (name: string): GslpDb => new GslpDb(name);
export const db = createDb('gslp-tracker');
