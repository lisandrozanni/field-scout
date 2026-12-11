import { db } from '../db';

export const pests = ['Chinche', 'Isoca', 'Trips', 'Arañuela', 'Pulgón'] as const;
export type Pest = (typeof pests)[number];

export type MonitoringRecord = {
  id: string;
  fieldId: number;
  pest: Pest;
  count: number;
  observation: string;
  capturedAt: string;
  status: 'pending' | 'synced' | 'error';
  errorMessage?: string;
  attempts: number;
  createdAt: string;
  photo?: { blob: Blob; mimeType: string };
};

function createId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type NewRecord = Pick<MonitoringRecord, 'fieldId' | 'pest' | 'count' | 'observation' | 'capturedAt' | 'photo'>;

export function saveMonitoringRecord(record: NewRecord) {
  return db.monitoringRecords.add({
    ...record,
    id: createId(),
    status: 'pending',
    attempts: 0,
    createdAt: new Date().toISOString(),
  });
}

export async function retryMonitoringRecord(id: string) {
  await db.monitoringRecords.where('id').equals(id).and(({ status }) => status === 'error')
    .modify({ status: 'pending', errorMessage: undefined });
}
