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

function createPhotoPath(id: string, mimeType: string): string {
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
    const photoPath = photo ? createPhotoPath(id, photo.mimetype) : null;
    let savedFile: string | undefined;

    try {
      return await this.database.transaction('READ COMMITTED', async (manager) => {
        await this.requireField(manager, input.fieldId, true);
        const inserted = await insertRecord(manager, {
          id,
          fieldId: input.fieldId,
          pest: input.pest,
          count: input.count,
          observation: input.observation ?? null,
          photoPath,
          capturedAt: capturedTimestamp(input.capturedAt),
        });

        if (!inserted) {
          const existing = await findRecord(manager, id);
          if (!existing) throw new InternalServerErrorException();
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
    const records = await listRecords(this.database.manager, fieldId);
    return records.map(presentRecord);
  }

  private async requireField(manager: EntityManager, fieldId: number, lock = false): Promise<void> {
    const inRange = fieldId >= MIN_FIELD_ID && fieldId <= MAX_FIELD_ID;
    if (!inRange || !(await fieldExists(manager, fieldId, lock))) {
      throw new NotFoundException(`Field ${fieldId} not found`);
    }
  }
}
