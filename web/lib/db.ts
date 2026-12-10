import Dexie, { type EntityTable } from 'dexie';
import type { Field, FieldSync } from './fields';
import type { MonitoringRecord } from './monitoring-records';

export const db = new Dexie('field-scout') as Dexie & {
  fields: EntityTable<Field, 'id'>;
  meta: EntityTable<FieldSync, 'id'>;
  monitoringRecords: EntityTable<MonitoringRecord, 'id'>;
};

db.version(1).stores({ fields: 'id', meta: 'id' });
db.version(2).stores({ monitoringRecords: 'id, status' });
