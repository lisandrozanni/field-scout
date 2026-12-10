import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { retryMonitoringRecord, type MonitoringRecord } from './monitoring-records';
import { synchronizeMonitoringRecords } from './monitoring-sync';

const apiUrl = 'https://api.example.test/';
const photo = { blob: new Blob(['jpeg data'], { type: 'image/jpeg' }), mimeType: 'image/jpeg' };
const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';

function record(overrides: Partial<MonitoringRecord> = {}): MonitoringRecord {
  return {
    id: firstId, fieldId: 4, pest: 'Arañuela', count: 7, observation: 'En el borde',
    capturedAt: '2026-12-10T08:00:00.000Z', createdAt: '2026-12-10T09:00:00.000Z',
    status: 'pending', attempts: 0, ...overrides,
  };
}

function sync(fetcher: typeof fetch) {
  return synchronizeMonitoringRecords({ apiUrl, fetcher });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((callback) => { resolve = callback; });
  return { promise, resolve };
}

beforeEach(async () => {
  await db.monitoringRecords.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('synchronizeMonitoringRecords', () => {
  it('envía el formulario con foto y 201 elimina la foto y el error local', async () => {
    await db.monitoringRecords.add(record({ photo, errorMessage: 'Error anterior' }));
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }));

    await expect(sync(fetcher)).resolves.toBe('complete');

    const [[url, request]] = fetcher.mock.calls;
    expect(url).toBe('https://api.example.test/monitoring-records');
    expect(request?.method).toBe('POST');
    const form = request?.body as FormData;
    expect(Object.fromEntries(form)).toMatchObject({
      id: firstId, fieldId: '4', pest: 'Arañuela', count: '7',
      observation: 'En el borde', capturedAt: '2026-12-10T08:00:00.000Z',
    });
    const file = form.get('photo') as File;
    expect(file.type).toBe('image/jpeg');
    expect(await file.text()).toBe('jpeg data');

    const saved = await db.monitoringRecords.get(firstId);
    expect(saved?.status).toBe('synced');
    expect(saved?.attempts).toBe(0);
    expect(saved).not.toHaveProperty('photo');
    expect(saved).not.toHaveProperty('errorMessage');
  });

  it('marca una carga existente como sincronizada con 200', async () => {
    await db.monitoringRecords.add(record());
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));

    await expect(sync(fetcher)).resolves.toBe('complete');

    expect((fetcher.mock.calls[0][1]?.body as FormData).has('photo')).toBe(false);
    expect(await db.monitoringRecords.get(firstId)).toMatchObject({ status: 'synced', attempts: 0 });
  });

  it('reutiliza el mismo UUID si el servidor recibió la carga antes del corte', async () => {
    await db.monitoringRecords.add(record({ photo }));
    const received = new Set<string>();
    const fetcher = vi.fn<typeof fetch>(async (_url, request) => {
      const id = String((request?.body as FormData).get('id'));
      if (received.has(id)) return new Response(null, { status: 200 });
      received.add(id);
      throw new TypeError('Connection lost');
    });

    await expect(sync(fetcher)).resolves.toBe('retry');
    const pending = await db.monitoringRecords.get(firstId);
    expect(pending).toMatchObject({ status: 'pending', attempts: 1 });
    expect(pending?.photo?.blob.size).toBe(photo.blob.size);
    await expect(sync(fetcher)).resolves.toBe('complete');

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(received.size).toBe(1);
    expect(await db.monitoringRecords.count()).toBe(1);
    expect(await db.monitoringRecords.get(firstId)).toMatchObject({ status: 'synced', attempts: 1 });
  });

  it('guarda el mensaje del 400, continúa en orden y reintenta errores solo al pedirlo', async () => {
    await db.monitoringRecords.bulkAdd([
      record({ id: firstId, createdAt: '2026-12-10T10:00:00.000Z' }),
      record({ id: secondId, photo }),
    ]);
    const delivered: string[] = [];
    const fetcher = vi.fn<typeof fetch>(async (_url, request) => {
      delivered.push(String((request?.body as FormData).get('id')));
      return delivered.length === 1
        ? Response.json({ message: ['El lote no existe', 'Conteo inválido'] }, { status: 400 })
        : new Response(null, { status: 201 });
    });

    await expect(sync(fetcher)).resolves.toBe('complete');
    expect(delivered).toEqual([secondId, firstId]);
    expect(await db.monitoringRecords.get(secondId)).toMatchObject({
      status: 'error', errorMessage: 'El lote no existe · Conteo inválido', attempts: 0,
    });
    expect((await db.monitoringRecords.get(secondId))?.photo?.blob.size).toBe(photo.blob.size);
    expect((await db.monitoringRecords.get(firstId))?.status).toBe('synced');

    await sync(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await retryMonitoringRecord(secondId);
    expect(await db.monitoringRecords.get(secondId)).not.toHaveProperty('errorMessage');
    await sync(fetcher);
    expect(delivered).toEqual([secondId, firstId, secondId]);
    expect((await db.monitoringRecords.get(secondId))?.status).toBe('synced');
  });

  it.each([500, 408, 429])('incrementa attempts y corta la cola ante un %i', async (status) => {
    await db.monitoringRecords.bulkAdd([record({ photo }), record({ id: secondId, createdAt: '2026-12-10T10:00:00.000Z' })]);
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status }));

    await expect(sync(fetcher)).resolves.toBe('retry');

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await db.monitoringRecords.get(firstId)).toMatchObject({ status: 'pending', attempts: 1 });
    expect(await db.monitoringRecords.get(secondId)).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('envía cada registro una sola vez y en serie ante llamadas simultáneas', async () => {
    await db.monitoringRecords.bulkAdd([record(), record({ id: secondId, createdAt: '2026-12-10T10:00:00.000Z' })]);
    const entered = deferred<void>();
    const response = deferred<Response>();
    const fetcher = vi.fn<typeof fetch>()
      .mockImplementationOnce(() => {
        entered.resolve();
        return response.promise;
      })
      .mockResolvedValueOnce(new Response(null, { status: 201 }));

    const first = sync(fetcher);
    await entered.promise;
    await expect(sync(fetcher)).resolves.toBe('busy');
    expect(fetcher).toHaveBeenCalledTimes(1);

    response.resolve(new Response(null, { status: 201 }));
    await expect(first).resolves.toBe('complete');
    expect(fetcher.mock.calls.map(([, request]) => (request?.body as FormData).get('id'))).toEqual([firstId, secondId]);
  });

  it('salta la corrida si otra pestaña tiene el bloqueo', async () => {
    await db.monitoringRecords.add(record());
    const lockRequest = vi.fn((_name, _options, callback: (lock: null) => unknown) => Promise.resolve(callback(null)));
    vi.stubGlobal('navigator', { locks: { request: lockRequest } });
    const fetcher = vi.fn<typeof fetch>();

    await expect(sync(fetcher)).resolves.toBe('busy');
    expect(lockRequest).toHaveBeenCalledWith('field-scout:monitoring-sync', { ifAvailable: true }, expect.any(Function));
    expect(fetcher).not.toHaveBeenCalled();
    expect(await db.monitoringRecords.get(firstId)).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('aborta un envío después de 20 segundos y conserva el registro pendiente', async () => {
    await db.monitoringRecords.add(record());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const started = deferred<AbortSignal>();
    const fetcher = vi.fn<typeof fetch>((_url, request) => new Promise((_resolve, reject) => {
      const signal = request?.signal as AbortSignal;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      started.resolve(signal);
    }));

    const result = sync(fetcher);
    const signal = await started.promise;
    await vi.advanceTimersByTimeAsync(19_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await expect(result).resolves.toBe('retry');
    expect(signal.aborted).toBe(true);
    expect(await db.monitoringRecords.get(firstId)).toMatchObject({ status: 'pending', attempts: 1 });
  });
});
