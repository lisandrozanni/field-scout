'use client';

import { liveQuery } from 'dexie';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDateTime } from '../../../lib/format-date-time';
import { db } from '../../../lib/db';
import type { Field } from '../../../lib/fields/field-catalog';
import type { MonitoringRecord } from '../../../lib/monitoring/monitoring-records';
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

const BUTTON_CLASS =
  'rounded-md border border-control-line bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-control-hover disabled:opacity-50';

type RecordsResult = MonitoringRecord[] | 'error';

function useMonitoringRecords() {
  const [result, setResult] = useState<RecordsResult>();

  useEffect(() => {
    let active = true;
    const subscription = liveQuery(getMonitoringRecords).subscribe({
      next(value) {
        if (active) setResult(value);
      },
      error() {
        if (active) setResult('error');
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return result;
}

async function getMonitoringRecords() {
  const sorted = await db.monitoringRecords.toCollection().sortBy('createdAt');
  return sorted.reverse();
}

function MonitoringItem({ record, name }: { record: MonitoringRecord; name: string }) {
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
      {record.status === 'error' && record.errorMessage && (
        <p className="mt-2 break-words text-xs text-red-900">{record.errorMessage}</p>
      )}
    </li>
  );
}

function MonitoringList({ fields }: Pick<Props, 'fields'>) {
  const records = useMonitoringRecords();
  const fieldNames = useMemo(() => new Map(fields.map(({ id, name }) => [id, name])), [fields]);

  if (records === 'error') {
    return <p role="alert" className="py-3 text-sm text-red-900">No se pudieron leer las cargas guardadas.</p>;
  }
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
        />
      ))}
    </ul>
  );
}

export default function MonitoringQueue({ fields, online, syncing, syncNow }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [hasPending, setHasPending] = useState(false);

  useEffect(() => {
    const subscription = liveQuery(async () => {
      const count = await db.monitoringRecords.where('status').equals('pending').limit(1).count();
      return count > 0;
    }).subscribe({
      next: setHasPending,
      error: () => setHasPending(false),
    });

    return () => subscription.unsubscribe();
  }, []);

  function openList() {
    dialogRef.current?.showModal();
    setOpen(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className={BUTTON_CLASS} onClick={openList}>
        Cargas
      </button>
      <button type="button" className={BUTTON_CLASS} disabled={!online || !hasPending || syncing} onClick={syncNow}>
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
        {open && <MonitoringList fields={fields} />}
      </MonitoringDialog>
    </div>
  );
}
