import Dexie, { type Table } from 'dexie';
import type { Override, Session, Settings } from '../engine';

export interface Meta {
  id: 'meta';
  settings: Settings;
  lastExportAt: string | null;
  finishedAtLastExport: number;
}

export class GslpDb extends Dexie {
  meta!: Table<Meta, string>;
  sessions!: Table<Session, string>;
  overrides!: Table<Override, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({ meta: 'id', sessions: 'id, startedAt, status', overrides: 'id, at' });
  }
}

export const createDb = (name: string): GslpDb => new GslpDb(name);
export const db = createDb('gslp-tracker');
