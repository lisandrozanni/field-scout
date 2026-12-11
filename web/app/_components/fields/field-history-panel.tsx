'use client';

import { useEffect, useState } from 'react';
import type { Field } from '../../../lib/fields/field-catalog';
import { formatDateTime } from '../../../lib/format-date-time';

type Props = { field: Field; online: boolean; onClose: () => void };
type Record = {
  id: string;
  pest: string;
  count: number;
  observation: string | null;
  capturedAt: string;
  photoUrl?: string;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
const BUTTON_CLASS = 'rounded-md border border-control-line bg-white px-2.5 py-1.5 text-sm font-medium hover:bg-control-hover';

function photoAddress(path: string) {
  try {
    const url = new URL(path, new URL(apiUrl ?? '', window.location.origin));
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return undefined;
  }
}

export default function FieldHistoryPanel({ field, online, onClose }: Props) {
  const [records, setRecords] = useState<Record[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const fieldId = field.id;

  useEffect(() => {
    if (!online) return;

    const controller = new AbortController();
    const { signal } = controller;
    setRecords(undefined);
    setFailed(false);

    async function loadHistory() {
      try {
        if (!apiUrl) throw new Error('API no configurada');

        const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/fields/${fieldId}/monitoring-records`, {
          signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const history: Record[] = await response.json();
        if (!Array.isArray(history)) throw new Error('Historial inválido');
        if (!signal.aborted) setRecords(history);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }

    void loadHistory();
    return () => controller.abort();
  }, [fieldId, online, retry]);

  return (
    <section aria-labelledby="field-history-title"
      className="absolute inset-x-0 bottom-0 z-[650] mx-auto flex max-h-[68dvh] max-w-2xl flex-col rounded-t-xl border border-line bg-surface text-ink shadow-xl">
      <header className="flex items-start justify-between gap-3 border-b border-line-subtle px-4 py-3">
        <div>
          <h2 id="field-history-title" className="text-lg font-semibold">{field.name}</h2>
          <p className="text-sm text-muted">{field.crop}</p>
        </div>
        <button type="button" className={BUTTON_CLASS} onClick={onClose}>Cerrar</button>
      </header>
      <div className="min-h-0 overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h3 className="text-sm font-semibold">Historial del lote</h3>
        {!online && <p className="mt-1 text-sm text-muted">El historial requiere conexión.</p>}
        {online && failed && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-red-900">No se pudo cargar el historial.</p>
            <button type="button" className={BUTTON_CLASS} onClick={() => setRetry((value) => value + 1)}>Reintentar</button>
          </div>
        )}
        {online && !failed && !records && <p role="status" className="mt-1 text-sm">Cargando historial…</p>}
        {online && records?.length === 0 && <p className="mt-1 text-sm">Sin monitoreos para este lote</p>}
        {online && records && records.length > 0 && (
          <ul aria-label="Historial del servidor" className="divide-y divide-line-subtle">
            {records.map(({ id, pest, count, observation, capturedAt, photoUrl }) => {
              const photo = photoUrl ? photoAddress(photoUrl) : undefined;
              return (
                <li key={id} className="flex items-start gap-3 py-2">
                  {photo && <img src={photo} alt="Foto del monitoreo" loading="lazy" width={72} height={72}
                    className="size-[72px] shrink-0 rounded-md bg-line-subtle object-cover" />}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{pest} · {count}</p>
                    <time dateTime={capturedAt} className="block text-xs text-muted">{formatDateTime(capturedAt)}</time>
                    {observation && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{observation}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
