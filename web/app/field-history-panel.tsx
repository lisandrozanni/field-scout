'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db } from '../lib/db';
import { fetchFieldHistory, historyPhotoUrl, type FieldHistory } from '../lib/field-history';
import type { Field } from '../lib/fields';

type Props = {
  field: Field;
  online: boolean;
  revision: number;
  onClose: () => void;
  onNewRecord: (id: number) => void;
};

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const button = 'rounded-md border border-[#bacbb9] bg-white px-2.5 py-1.5 text-sm font-medium hover:bg-[#edf3eb]';

function Capture({ pest, count, observation, capturedAt }: {
  pest: string; count: number; observation?: string | null; capturedAt: string;
}) {
  return (
    <>
      <p className="font-medium">{pest} · {count}</p>
      <time dateTime={capturedAt} className="block text-xs text-[#415445]">
        {dateFormat.format(new Date(capturedAt))}
      </time>
      {observation && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{observation}</p>}
    </>
  );
}

export default function FieldHistoryPanel({ field, online, revision, onClose, onNewRecord }: Props) {
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [fresh, setFresh] = useState<FieldHistory>();
  const [enlarged, setEnlarged] = useState<string>();
  const photoDialog = useRef<HTMLDialogElement>(null);
  const fieldId = field.id;

  const cached = useLiveQuery(() => db.fieldHistory.get(fieldId).catch(() => undefined), [fieldId]);
  const local = useLiveQuery(() => db.monitoringRecords.where('fieldId').equals(fieldId)
    .and(({ status }) => status === 'pending' || status === 'error')
    .reverse().sortBy('createdAt'), [fieldId]);

  useEffect(() => {
    if (!online) return;

    const controller = new AbortController();
    const { signal } = controller;
    setStatus('loading');
    void fetchFieldHistory(fieldId, signal).then((history) => {
      if (signal.aborted) return;
      setFresh(history);
      setStatus('ready');
      return db.fieldHistory.put(history).catch(() => undefined);
    }).catch(() => {
      if (!signal.aborted) setStatus('error');
    });
    return () => controller.abort();
  }, [fieldId, online, revision, retry]);

  const history = fresh ?? cached;
  const showCachedTime = history && (!online || status === 'error');

  return (
    <section aria-labelledby="field-history-title"
      className="absolute inset-x-0 bottom-0 z-[650] mx-auto flex max-h-[68dvh] max-w-2xl flex-col rounded-t-xl border border-[#cad6c8] bg-[#f6f8f3] text-[#182b20] shadow-xl">
      <header className="flex items-start justify-between gap-3 border-b border-[#dbe4d8] px-4 py-3">
        <div className="min-w-0">
          <h2 id="field-history-title" className="break-words text-lg font-semibold">{field.name}</h2>
          <p className="break-words text-sm text-[#415445]">{field.crop}</p>
        </div>
        <button type="button" className={button} onClick={onClose}>Cerrar</button>
      </header>
      <div className="min-h-0 overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => onNewRecord(fieldId)}
          className="mb-4 rounded-md bg-[#204c34] px-3 py-2 text-sm font-semibold text-white">
          Nueva carga en este lote
        </button>
        <h3 className="text-sm font-semibold">Historial del lote</h3>
        {!online && <p role="status" className="mt-1 text-sm text-[#415445]">Sin conexión. El historial requiere conexión para actualizarse.</p>}
        {online && status === 'loading' && <p role="status" className="mt-1 text-sm">Cargando historial…</p>}
        {online && status === 'error' && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-red-900">No se pudo actualizar el historial.</p>
            <button type="button" className={button} onClick={() => setRetry((value) => value + 1)}>Reintentar</button>
          </div>
        )}
        {showCachedTime && (
          <p className="mt-1 text-xs text-[#415445]">
            Última actualización: <time dateTime={history.updatedAt}>{dateFormat.format(new Date(history.updatedAt))}</time>
          </p>
        )}
        {history && (history.records.length ? (
          <ul aria-label="Historial del servidor" className="mt-1 divide-y divide-[#dbe4d8]">
            {history.records.map((record) => {
              const photoUrl = record.photoUrl ? historyPhotoUrl(record.photoUrl) : undefined;
              return (
                <li key={record.id} className="flex items-start gap-3 py-2">
                  {photoUrl && (
                    <button type="button" aria-label="Abrir foto del monitoreo" className="shrink-0"
                      onClick={() => {
                        setEnlarged(photoUrl);
                        photoDialog.current?.showModal();
                      }}>
                      <img src={photoUrl} alt="Foto del monitoreo" loading="lazy" width={72} height={72}
                        className="size-[72px] rounded-md bg-[#dbe4d8] object-cover" />
                    </button>
                  )}
                  <div className="min-w-0">
                    <Capture {...record} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-1 text-sm">Sin monitoreos para este lote</p>)}
        <div className="mt-4 border-t border-[#cad6c8] pt-3">
          <h3 className="text-sm font-semibold">Pendientes de este dispositivo</h3>
          {local && (local.length ? (
            <ul aria-label="Pendientes de este dispositivo" className="divide-y divide-[#dbe4d8]">
              {local.map((record) => (
                <li key={record.id} className="py-2">
                  <Capture {...record} />
                  <p className={record.status === 'error' ? 'text-xs text-red-900' : 'text-xs text-amber-900'}>
                    {record.status === 'error' ? `Error${record.errorMessage ? `: ${record.errorMessage}` : ''}` : 'Pendiente'}
                  </p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-1 text-sm text-[#415445]">Sin cargas pendientes.</p>)}
        </div>
      </div>
      <dialog ref={photoDialog} aria-label="Foto del monitoreo" onClose={() => setEnlarged(undefined)}
        className="fixed inset-0 m-auto max-h-[90dvh] max-w-[94vw] overflow-auto rounded-lg bg-[#f6f8f3] p-3 backdrop:bg-black/65">
        <button type="button" className={button} onClick={() => photoDialog.current?.close()}>Cerrar foto</button>
        {enlarged && <img src={enlarged} alt="Foto del monitoreo ampliada" className="mt-2 max-h-[75dvh] w-auto object-contain" />}
      </dialog>
    </section>
  );
}
