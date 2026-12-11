'use client';

import { liveQuery } from 'dexie';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDateTime } from '../../../lib/format-date-time';
import { db } from '../../../lib/db';
import type { Field } from '../../../lib/fields/field-catalog';
import { retryMonitoringRecord, type MonitoringRecord } from '../../../lib/monitoring/monitoring-records';
import MonitoringDialog from './monitoring-dialog';

type Props = {
  fields: readonly Field[];
  online: boolean;
  syncing: boolean;
  syncNow: () => void;
};

type RecordStatus = MonitoringRecord['status'];

const STATE_LABELS: Record<RecordStatus, { label: string; color: string }> = {
  pending: { label: 'Pendiente', color: 'bg-amber-100 text-amber-950' },
  synced: { label: 'Sincronizado', color: 'bg-emerald-100 text-emerald-950' },
  error: { label: 'Error', color: 'bg-red-100 text-red-900' },
};

const RETRY_FAILED_MESSAGE = 'No se pudo volver a poner la carga en espera.';

const BUTTON_CLASS =
  'rounded-md border border-control-line bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-control-hover disabled:opacity-50';

type RecordsResult = { value: MonitoringRecord[] } | { error: unknown };

function useMonitoringRecords() {
  const [result, setResult] = useState<RecordsResult>();

  useEffect(() => {
    let active = true;
    const subscription = liveQuery(getMonitoringRecords).subscribe({
      next(value) {
        if (active) setResult({ value });
      },
      error(error: unknown) {
        if (active) setResult({ error });
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (result && 'error' in result) throw result.error;
  return result?.value;
}

async function getMonitoringRecords() {
  const sorted = await db.monitoringRecords.toCollection().sortBy('createdAt');
  return sorted.reverse();
}

function useRetry(recordId: MonitoringRecord['id'], syncNow: () => void) {
  const [retrying, setRetrying] = useState(false);
  const [failed, setFailed] = useState(false);

  async function retry() {
    setRetrying(true);
    setFailed(false);
    try {
      await retryMonitoringRecord(recordId);
      syncNow();
    } catch {
      setFailed(true);
    } finally {
      setRetrying(false);
    }
  }

  return { retrying, failed, retry };
}

function RetrySection({ record, syncNow }: { record: MonitoringRecord; syncNow: () => void }) {
  const { retrying, failed, retry } = useRetry(record.id, syncNow);

  return (
    <div className="mt-2 space-y-1.5">
      {record.errorMessage && <p className="break-words text-xs text-red-900">{record.errorMessage}</p>}
      <button type="button" className={BUTTON_CLASS} disabled={retrying} onClick={() => void retry()}>
        Reintentar
      </button>
      {failed && (
        <p role="alert" className="text-xs text-red-900">
          {RETRY_FAILED_MESSAGE}
        </p>
      )}
    </div>
  );
}

function MonitoringItem({
  record,
  name,
  syncNow,
}: {
  record: MonitoringRecord;
  name: string;
  syncNow: () => void;
}) {
  const status = STATE_LABELS[record.status];

  return (
    <li className="border-b border-line-subtle py-3 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <h3 className="break-words text-sm font-semibold">{name}</h3>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.color}`}>{status.label}</span>
      </div>
      <p className="mt-1 text-sm">
        {record.pest} · {record.count}
      </p>
      <time className="block text-xs text-muted" dateTime={record.capturedAt}>
        {formatDateTime(record.capturedAt)}
      </time>
      {record.status === 'error' && <RetrySection record={record} syncNow={syncNow} />}
    </li>
  );
}

function MonitoringList({ fields, syncNow }: Pick<Props, 'fields' | 'syncNow'>) {
  const records = useMonitoringRecords();
  const fieldNames = useMemo(() => new Map(fields.map(({ id, name }) => [id, name])), [fields]);

  if (!records) {
    return (
      <p role="status" className="py-3 text-sm">
        Cargando registros…
      </p>
    );
  }
  if (!records.length) return <p className="py-3 text-sm">Todavía no hay cargas.</p>;

  return (
    <ul aria-label="Cargas de monitoreo">
      {records.map((record) => (
        <MonitoringItem
          key={record.id}
          record={record}
          name={fieldNames.get(record.fieldId) ?? `Lote #${record.fieldId}`}
          syncNow={syncNow}
        />
      ))}
    </ul>
  );
}

export default function MonitoringQueue({ fields, online, syncing, syncNow }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function openList() {
    dialogRef.current?.showModal();
    setOpen(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className={BUTTON_CLASS} onClick={openList}>
        Cargas
      </button>
      <button type="button" className={BUTTON_CLASS} disabled={!online || syncing} onClick={syncNow}>
        {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
      </button>
      <MonitoringDialog
        ref={dialogRef}
        aria-labelledby="monitoring-queue-title"
        onClose={() => setOpen(false)}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="monitoring-queue-title" className="text-lg font-semibold">
            Cargas de monitoreo
          </h2>
          <button type="button" className={BUTTON_CLASS} onClick={() => dialogRef.current?.close()}>
            Cerrar
          </button>
        </div>
        {open && <MonitoringList fields={fields} syncNow={syncNow} />}
      </MonitoringDialog>
    </div>
  );
}
