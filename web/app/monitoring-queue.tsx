'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db } from '../lib/db';
import type { Field } from '../lib/fields';
import { retryMonitoringRecord, type MonitoringRecord } from '../lib/monitoring-records';

type Props = {
  fields: readonly Field[];
  online: boolean;
  syncing: boolean;
  syncNow: () => void;
};

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const stateLabels = {
  pending: { label: 'Pendiente', color: 'bg-amber-100 text-amber-950' },
  synced: { label: 'Sincronizado', color: 'bg-emerald-100 text-emerald-950' },
  error: { label: 'Error', color: 'bg-red-100 text-red-900' },
};
const buttonClass = 'rounded-md border border-[#bacbb9] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#edf3eb] disabled:opacity-50';

function Thumbnail({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const address = URL.createObjectURL(blob);
    setUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [blob]);

  return url && <img src={url} alt="Foto de la carga" className="size-14 shrink-0 rounded-md object-cover" />;
}

function MonitoringItem({ record, name, syncNow }: {
  record: MonitoringRecord;
  name: string;
  syncNow: () => void;
}) {
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const status = stateLabels[record.status];

  async function retry() {
    setRetrying(true);
    setRetryFailed(false);
    try {
      await retryMonitoringRecord(record.id);
      syncNow();
    } catch {
      setRetryFailed(true);
    } finally {
      setRetrying(false);
    }
  }

  return (
    <li className="border-b border-[#dbe4d8] py-3 last:border-0">
      <div className="flex items-start gap-3">
        {record.photo && <Thumbnail blob={record.photo.blob} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="break-words text-sm font-semibold">{name}</h3>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.color}`}>{status.label}</span>
          </div>
          <p className="mt-1 text-sm">{record.pest} · {record.count}</p>
          <time className="block text-xs text-[#415445]" dateTime={record.capturedAt}>
            {dateFormat.format(new Date(record.capturedAt))}
          </time>
          {record.status === 'error' && (
            <div className="mt-2 space-y-1.5">
              {record.errorMessage && <p className="break-words text-xs text-red-900">{record.errorMessage}</p>}
              <button type="button" className={buttonClass} disabled={retrying} onClick={() => void retry()}>
                Reintentar
              </button>
              {retryFailed && <p role="alert" className="text-xs text-red-900">No se pudo volver a poner la carga en espera.</p>}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function MonitoringList({ fields, syncNow }: Pick<Props, 'fields' | 'syncNow'>) {
  const records = useLiveQuery(async () => {
    const sorted = await db.monitoringRecords.toCollection().sortBy('createdAt');
    return sorted.reverse();
  });

  if (!records) return <p role="status" className="py-3 text-sm">Cargando registros…</p>;
  if (!records.length) return <p className="py-3 text-sm">Todavía no hay cargas.</p>;

  return (
    <ul aria-label="Cargas de monitoreo">
      {records.map((record) => (
        <MonitoringItem key={record.id} record={record}
          name={fields.find(({ id }) => id === record.fieldId)?.name ?? `Lote #${record.fieldId}`}
          syncNow={syncNow} />
      ))}
    </ul>
  );
}

export default function MonitoringQueue({ fields, online, syncing, syncNow }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const counts = useLiveQuery(() => db.transaction('r', db.monitoringRecords, async () => {
    const pending = await db.monitoringRecords.where('status').equals('pending').count();
    const errors = await db.monitoringRecords.where('status').equals('error').count();
    return { pending, errors };
  }));

  function openList() {
    dialog.current?.showModal();
    setOpen(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className={buttonClass} onClick={openList}>Cargas</button>
      <span role="status" className="px-0.5 text-xs text-[#415445]">
        Pendientes: {counts?.pending ?? '—'} · Errores: {counts?.errors ?? '—'}
      </span>
      <button type="button" className={buttonClass} disabled={!online || syncing} onClick={syncNow}>
        {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
      </button>
      <dialog ref={dialog} aria-labelledby="monitoring-queue-title" onClose={() => setOpen(false)}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto m-0 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-xl bg-[#f6f8f3] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#182b20] shadow-xl backdrop:bg-black/40 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id="monitoring-queue-title" className="text-lg font-semibold">Cargas de monitoreo</h2>
          <button type="button" className={buttonClass} onClick={() => dialog.current?.close()}>Cerrar</button>
        </div>
        {open && <MonitoringList fields={fields} syncNow={syncNow} />}
      </dialog>
    </div>
  );
}
