import { randomUUID } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, QueryFailedError, type EntityManager } from 'typeorm';
import { MAX_FIELD_ID, MIN_FIELD_ID } from '../fields/field-id';
import { uploadsDirectory } from '../uploads.config';
import type { CreateMonitoringRecordDto } from './create-monitoring-record.dto';
import { fieldExists, findRecord, insertRecord, listRecords, type MonitoringRecord } from './monitoring-records.repository';

const CAPTURE_TIMESTAMP_ERROR_CODES = ['22007', '22008', '22009'];

function capturedTimestamp(value: string) {
  if (!value.includes('T')) return `${value}T00:00:00Z`;
  return /(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`;
}

function createPhotoName(id: string, mimeType: string): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.slice('image/'.length);
  return `${id}-${randomUUID()}.${extension}`;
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
    const photoName = photo ? createPhotoName(id, photo.mimetype) : null;
    let photoPathToCleanUp: string | undefined;

    try {
      return await this.database.transaction('READ COMMITTED', async (manager) => {
        await this.requireField(manager, input.fieldId, { lockForReference: true });
        const insertedRecord = await insertRecord(manager, {
          id,
          fieldId: input.fieldId,
          pest: input.pest,
          count: input.count,
          observation: input.observation ?? null,
          photoPath: photoName,
          capturedAt: capturedTimestamp(input.capturedAt),
        });

        if (!insertedRecord) {
          const existing = await findRecord(manager, id);
          if (!existing) throw new InternalServerErrorException();
          return { inserted: false, record: presentRecord(existing) };
        }

        if (photo && photoName) {
          const target = join(uploadsDirectory, photoName);
          const file = await open(target, 'wx');
          photoPathToCleanUp = target;
          try {
            await file.writeFile(photo.buffer);
          } finally {
            await file.close();
          }
        }

        return { inserted: true, record: presentRecord(insertedRecord) };
      });
    } catch (error) {
      if (photoPathToCleanUp) {
        await rm(photoPathToCleanUp, { force: true }).catch((cleanupError: unknown) => {
          this.logger.error(`Failed to remove upload ${photoPathToCleanUp}`, cleanupError);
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
    const records = await listRecords(this.database.manager, fieldId);
    return records.map(presentRecord);
  }

  private async requireField(
    manager: EntityManager,
    fieldId: number,
    { lockForReference = false } = {},
  ): Promise<void> {
    const inRange = fieldId >= MIN_FIELD_ID && fieldId <= MAX_FIELD_ID;
    if (!inRange || !(await fieldExists(manager, fieldId, lockForReference))) {
      throw new NotFoundException(`Field ${fieldId} not found`);
    }
  }
}
