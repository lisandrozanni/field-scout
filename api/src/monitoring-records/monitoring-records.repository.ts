import type { EntityManager } from 'typeorm';
import type { CreateMonitoringRecordDto } from './create-monitoring-record.dto';

export type MonitoringRecord = Pick<CreateMonitoringRecordDto, 'id' | 'fieldId' | 'pest' | 'count'> & {
  observation: string | null;
  photoPath: string | null;
  capturedAt: Date;
  createdAt: Date;
};

const RECORD_COLUMNS = `
  id, field_id AS "fieldId", pest, count, observation, photo_path AS "photoPath",
  captured_at AS "capturedAt", created_at AS "createdAt"
`;

export async function insertRecord(
  manager: EntityManager,
  { id, fieldId, pest, count, observation, photoPath, capturedAt }: Omit<MonitoringRecord, 'createdAt' | 'capturedAt'> & {
    capturedAt: string;
  },
): Promise<MonitoringRecord | undefined> {
  const [record] = await manager.query<MonitoringRecord[]>(
    `
      INSERT INTO monitoring_records (id, field_id, pest, count, observation, photo_path, captured_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING
      RETURNING ${RECORD_COLUMNS}
    `,
    [id, fieldId, pest, count, observation, photoPath, capturedAt],
  );
  return record;
}

export async function findRecord(manager: EntityManager, id: string): Promise<MonitoringRecord | undefined> {
  const [record] = await manager.query<MonitoringRecord[]>(
    `SELECT ${RECORD_COLUMNS} FROM monitoring_records WHERE id = $1`,
    [id],
  );
  return record;
}

export function listRecords(manager: EntityManager, fieldId: number): Promise<MonitoringRecord[]> {
  return manager.query<MonitoringRecord[]>(
    `
      SELECT ${RECORD_COLUMNS} FROM monitoring_records
      WHERE field_id = $1
      ORDER BY captured_at DESC, created_at DESC
    `,
    [fieldId],
  );
}

export async function fieldExists(manager: EntityManager, fieldId: number, lockForReference: boolean): Promise<boolean> {
  const [field] = await manager.query<{ id: number }[]>(
    `SELECT id FROM fields WHERE id = $1 ${lockForReference ? 'FOR KEY SHARE' : ''}`,
    [fieldId],
  );
  return field !== undefined;
}
