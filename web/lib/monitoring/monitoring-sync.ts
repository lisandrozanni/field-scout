import { db } from '../db';
import type { MonitoringRecord } from './monitoring-records';

type SyncResult = 'complete' | 'retry' | 'busy' | 'unconfigured';
type Delivery = 'synced' | 'retry' | { error: string };
type SyncOptions = {
  apiUrl?: string;
  fetcher?: typeof fetch;
  onSynced?: (fieldIds: number[]) => void;
};

const SYNC_LOCK_NAME = 'field-scout:monitoring-sync';
const REQUEST_TIMEOUT_MS = 20_000;
let running = false;

async function apiError(response: Response): Promise<string> {
  const fallback = `La API respondió con HTTP ${response.status}.`;
  const text = (await response.text()).trim();
  if (!text) return fallback;
  try {
    const body: { message?: unknown } | null = JSON.parse(text);
    if (typeof body?.message === 'string' && body.message.trim()) return body.message;
    if (Array.isArray(body?.message)) {
      return body.message.filter((item) => typeof item === 'string').join(' · ') || fallback;
    }
  } catch {
    if (!response.headers.get('content-type')?.includes('text/html')) return text;
  }
  return fallback;
}

function createMonitoringForm(record: MonitoringRecord): FormData {
  const form = new FormData();
  form.set('id', record.id);
  form.set('fieldId', String(record.fieldId));
  form.set('pest', record.pest);
  form.set('count', String(record.count));
  form.set('observation', record.observation);
  form.set('capturedAt', record.capturedAt);
  if (record.photo) {
    const { blob, mimeType } = record.photo;
    form.set('photo', blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType), 'photo.jpg');
  }

  return form;
}

function isPermanentClientError(status: number) {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

async function deliver(url: string, record: MonitoringRecord, fetcher: typeof fetch): Promise<Delivery> {
  const body = createMonitoringForm(record);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetcher(url, { method: 'POST', body, signal: controller.signal });
    const { status } = response;
    if (status === 201 || status === 200) return 'synced';
    if (isPermanentClientError(status)) {
      return { error: await apiError(response) };
    }
    return 'retry';
  } catch {
    return 'retry';
  } finally {
    clearTimeout(timeout);
  }
}

async function sendPending(apiUrl: string, fetcher: typeof fetch, syncedFields: Set<number>): Promise<SyncResult> {
  const url = `${apiUrl.replace(/\/+$/, '')}/monitoring-records`;
  const records = await db.monitoringRecords.where('status').equals('pending').sortBy('createdAt');

  for (const record of records) {
    const result = await deliver(url, record, fetcher);
    const pending = db.monitoringRecords.where('id').equals(record.id).and(({ status }) => status === 'pending');
    if (result === 'synced') {
      const updated = await pending.modify({ status: 'synced', errorMessage: undefined, photo: undefined });
      if (updated) syncedFields.add(record.fieldId);
    } else if (result === 'retry') {
      await pending.modify((current) => {
        current.attempts++;
      });
      return 'retry';
    } else {
      await pending.modify({ status: 'error', errorMessage: result.error });
    }
  }
  return 'complete';
}

export async function synchronizeMonitoringRecords({
  apiUrl = process.env.NEXT_PUBLIC_API_URL,
  fetcher = globalThis.fetch.bind(globalThis),
  onSynced,
}: SyncOptions = {}): Promise<SyncResult> {
  if (!apiUrl) return 'unconfigured';
  if (running) return 'busy';

  running = true;
  const syncedFields = new Set<number>();
  try {
    const locks = globalThis.navigator?.locks;
    if (locks) {
      return await locks.request(SYNC_LOCK_NAME, { ifAvailable: true }, (lock) =>
        lock ? sendPending(apiUrl, fetcher, syncedFields) : 'busy');
    }
    return await sendPending(apiUrl, fetcher, syncedFields);
  } finally {
    running = false;
    if (syncedFields.size) onSynced?.([...syncedFields]);
  }
}
