import { randomUUID } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { uploadsDirectory } from '../uploads.config';
import type { CreateMonitoringRecordDto } from './create-monitoring-record.dto';

type MonitoringRecord = Pick<CreateMonitoringRecordDto, 'id' | 'fieldId' | 'pest' | 'count'> & {
  observation: string | null;
  photoPath: string | null;
  capturedAt: Date;
  createdAt: Date;
};

const RECORD_COLUMNS = `
  id, field_id AS "fieldId", pest, count, observation, photo_path AS "photoPath",
  captured_at AS "capturedAt", created_at AS "createdAt"
`;
const CAPTURE_TIMESTAMP_ERROR_CODES = ['22007', '22008', '22009'];

function capturedTimestamp(value: string) {
  if (!value.includes('T')) return `${value}T00:00:00Z`;
  return /(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`;
}

function presentRecord({ photoPath, ...record }: MonitoringRecord) {
  return photoPath ? { ...record, photoUrl: `/uploads/${photoPath}` } : record;
}

@Injectable()
export class MonitoringRecordsService {
  private readonly logger = new Logger(MonitoringRecordsService.name);

  constructor(private readonly database: DataSource) {}

  async create(input: CreateMonitoringRecordDto, photo?: Express.Multer.File) {
    const id = input.id.toLowerCase();
    const extension = photo?.mimetype === 'image/jpeg' ? 'jpg' : photo?.mimetype.slice('image/'.length);
    const photoPath = photo ? `${id}-${randomUUID()}.${extension}` : null;
    let savedFile: string | undefined;

    try {
      return await this.database.transaction('READ COMMITTED', async (manager) => {
        await this.requireField(manager, input.fieldId, true);
        const inserted = await this.insertRecord(manager, input, id, photoPath);

        if (!inserted) {
          const [existing] = await manager.query<MonitoringRecord[]>(
            `SELECT ${RECORD_COLUMNS} FROM monitoring_records WHERE id = $1`,
            [id],
          );
          return { inserted: false, record: presentRecord(existing) };
        }

        if (photo && photoPath) {
          const target = join(uploadsDirectory, photoPath);
          const file = await open(target, 'wx');
          savedFile = target;
          try {
            await file.writeFile(photo.buffer);
          } finally {
            await file.close();
          }
        }

        return { inserted: true, record: presentRecord(inserted) };
      });
    } catch (error) {
      if (savedFile) {
        await rm(savedFile, { force: true }).catch((cleanupError: unknown) => {
          this.logger.error(`Failed to remove upload ${savedFile}`, cleanupError);
        });
      }
      if (error instanceof QueryFailedError && CAPTURE_TIMESTAMP_ERROR_CODES.includes(error.driverError.code)) {
        throw new BadRequestException('capturedAt must be a valid ISO 8601 date');
      }
      throw error;
    }
  }

  async list(fieldId: number) {
    await this.requireField(this.database.manager, fieldId);
    const records = await this.database.query<MonitoringRecord[]>(
      `
        SELECT ${RECORD_COLUMNS} FROM monitoring_records
        WHERE field_id = $1
        ORDER BY captured_at DESC, created_at DESC
      `,
      [fieldId],
    );
    return records.map(presentRecord);
  }

  private async insertRecord(
    manager: EntityManager,
    { fieldId, pest, count, observation, capturedAt }: CreateMonitoringRecordDto,
    id: string,
    photoPath: string | null,
  ): Promise<MonitoringRecord | undefined> {
    const [record] = await manager.query<MonitoringRecord[]>(
      `
        INSERT INTO monitoring_records (id, field_id, pest, count, observation, photo_path, captured_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO NOTHING
        RETURNING ${RECORD_COLUMNS}
      `,
      [id, fieldId, pest, count, observation ?? null, photoPath, capturedTimestamp(capturedAt)],
    );
    return record;
  }

  private async requireField(manager: EntityManager, fieldId: number, lock = false): Promise<void> {
    if (fieldId < -2147483648 || fieldId > 2147483647) {
      throw new NotFoundException(`Field ${fieldId} not found`);
    }
    const [field] = await manager.query<{ id: number }[]>(
      `SELECT id FROM fields WHERE id = $1 ${lock ? 'FOR KEY SHARE' : ''}`,
      [fieldId],
    );
    if (!field) {
      throw new NotFoundException(`Field ${fieldId} not found`);
    }
  }
}
