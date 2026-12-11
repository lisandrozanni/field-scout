import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { db } from '../db';
import type { MonitoringRecord } from './monitoring-records';
import { synchronizeMonitoringRecords } from './monitoring-sync';

const FIRST_ID = '00000000-0000-4000-8000-000000000001';
const NEXT_ID = '00000000-0000-4000-8000-000000000002';
const CREATED_AT = '2026-12-10T08:00:00.000Z';
const photo = { blob: new Blob(['jpeg'], { type: 'image/jpeg' }), mimeType: 'image/jpeg' };

function record(overrides: Partial<MonitoringRecord> = {}): MonitoringRecord {
  return {
    id: FIRST_ID, fieldId: 4, pest: 'Arañuela', count: 7, observation: 'En el borde',
    capturedAt: CREATED_AT, createdAt: CREATED_AT, status: 'pending', attempts: 0, ...overrides,
  };
}

function fetchMock(...statuses: number[]) {
  const fetcher = vi.fn<typeof fetch>();
  for (const status of statuses) fetcher.mockResolvedValueOnce(new Response(null, { status }));
  return fetcher;
}

function sync(fetcher: typeof fetch) {
  return synchronizeMonitoringRecords({ apiUrl: 'https://api.example.test', fetcher });
}

beforeEach(async () => {
  await db.monitoringRecords.clear();
});

it.each([200, 201])('marca %i como sincronizado y libera la foto', async (status) => {
  await db.monitoringRecords.add(record({ photo, errorMessage: 'Anterior' }));
  const fetcher = fetchMock(status);
  await sync(fetcher);

  const form = fetcher.mock.calls[0][1]?.body as FormData;
  expect(Object.fromEntries(form)).toMatchObject({
    id: FIRST_ID, fieldId: '4', pest: 'Arañuela', count: '7', observation: 'En el borde', capturedAt: CREATED_AT,
  });
  expect((form.get('photo') as File).type).toBe('image/jpeg');
  const saved = await db.monitoringRecords.get(FIRST_ID);
  expect(saved?.status).toBe('synced');
  expect(saved).not.toHaveProperty('photo');
  expect(saved).not.toHaveProperty('errorMessage');
});

it('reenvía el mismo UUID si se corta la conexión antes de recibir la confirmación', async () => {
  await db.monitoringRecords.add(record({ photo }));
  const fetcher = vi.fn<typeof fetch>()
    .mockRejectedValueOnce(new TypeError('Sin conexión'))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));

  await expect(sync(fetcher)).resolves.toBe('retry');
  expect(await db.monitoringRecords.get(FIRST_ID)).toMatchObject({ status: 'pending', attempts: 1, photo });
  await sync(fetcher);
  expect(fetcher.mock.calls.map(([, request]) => (request?.body as FormData).get('id'))).toEqual([FIRST_ID, FIRST_ID]);
  expect(await db.monitoringRecords.count()).toBe(1);
  expect((await db.monitoringRecords.get(FIRST_ID))?.status).toBe('synced');
});

it('guarda el error 400 y sigue con la siguiente carga por fecha', async () => {
  await db.monitoringRecords.bulkAdd([
    record({ createdAt: '2026-12-10T09:00:00.000Z' }),
    record({ id: NEXT_ID }),
  ]);
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ message: ['Lote inválido', 'Conteo inválido'] }, { status: 400 }))
    .mockResolvedValueOnce(new Response(null, { status: 201 }));

  await sync(fetcher);
  expect(await db.monitoringRecords.get(NEXT_ID)).toMatchObject({ status: 'error', errorMessage: 'Lote inválido · Conteo inválido' });
  expect((await db.monitoringRecords.get(FIRST_ID))?.status).toBe('synced');
  await sync(fetcher);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it.each([408, 429, 500])('un %i deja la carga pendiente y detiene la cola', async (status) => {
  await db.monitoringRecords.bulkAdd([record(), record({ id: NEXT_ID })]);
  const fetcher = fetchMock(status);

  await expect(sync(fetcher)).resolves.toBe('retry');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await db.monitoringRecords.get(FIRST_ID)).toMatchObject({ status: 'pending', attempts: 1 });
  expect(await db.monitoringRecords.get(NEXT_ID)).toMatchObject({ status: 'pending', attempts: 0 });
});

it('hace un solo envío por registro ante dos corridas simultáneas', async () => {
  await db.monitoringRecords.bulkAdd([record(), record({ id: NEXT_ID })]);
  const fetcher = fetchMock(201, 201);

  expect(await Promise.all([sync(fetcher), sync(fetcher)])).toEqual(['complete', 'busy']);
  expect(fetcher.mock.calls.map(([, request]) => (request?.body as FormData).get('id'))).toEqual([FIRST_ID, NEXT_ID]);
});
