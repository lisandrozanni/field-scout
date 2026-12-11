import Dexie, { type EntityTable } from 'dexie';
import type { Field, FieldSync } from './fields/field-catalog';
import type { FieldHistory } from './fields/field-history';
import type { MonitoringRecord } from './monitoring/monitoring-records';

export const db = new Dexie('field-scout') as Dexie & {
  fields: EntityTable<Field, 'id'>;
  meta: EntityTable<FieldSync, 'id'>;
  fieldHistory: EntityTable<FieldHistory, 'fieldId'>;
  monitoringRecords: EntityTable<MonitoringRecord, 'id'>;
};

db.version(1).stores({ fields: 'id', meta: 'id' });
db.version(2).stores({ monitoringRecords: 'id, status' });

db.version(3).stores({ monitoringRecords: 'id, status, fieldId', fieldHistory: 'fieldId' });
