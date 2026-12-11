'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '../../../lib/format-date-time';
import { historyPhotoUrl, type FieldHistory } from '../../../lib/fields/field-history';
import type { Field } from '../../../lib/fields/field-catalog';
import { useFieldHistory, usePendingRecords } from '../../../lib/fields/use-field-history';

type Props = {
  field: Field;
  online: boolean;
  revision: number;
  onClose: () => void;
  onNewRecord: (id: number) => void;
};

type CaptureData = {
  pest: string;
  count: number;
  observation?: string | null;
  capturedAt: string;
};

type PendingRecord = CaptureData & {
  id: string;
  status: string;
  errorMessage?: string | null;
};

const THUMBNAIL_SIZE = 72;

const BUTTON_CLASS =
  'rounded-md border border-control-line bg-white px-2.5 py-1.5 text-sm font-medium hover:bg-control-hover';
const PRIMARY_BUTTON_CLASS = 'mb-4 rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white';
const PANEL_CLASS =
  'absolute inset-x-0 bottom-0 z-[650] mx-auto flex max-h-[68dvh] max-w-2xl flex-col rounded-t-xl border border-line bg-surface text-ink shadow-xl';
const DIALOG_CLASS =
  'fixed inset-0 m-auto max-h-[90dvh] max-w-[94vw] overflow-auto rounded-lg bg-surface p-3 backdrop:bg-black/65';

function getPendingLabel({ status, errorMessage }: PendingRecord): string {
  if (status !== 'error') return 'Pendiente';
  return errorMessage ? `Error: ${errorMessage}` : 'Error';
}

function Capture({ pest, count, observation, capturedAt }: CaptureData) {
  return (
    <>
      <p className="font-medium">
        {pest} · {count}
      </p>
      <time dateTime={capturedAt} className="block text-xs text-muted">
        {formatDateTime(capturedAt)}
      </time>
      {observation && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{observation}</p>}
    </>
  );
}

function HistoryItem({
  record,
  onOpenPhoto,
}: {
  record: FieldHistory['records'][number];
  onOpenPhoto: (url: string) => void;
}) {
  const photoUrl = record.photoUrl ? historyPhotoUrl(record.photoUrl) : undefined;

  return (
    <li className="flex items-start gap-3 py-2">
      {photoUrl && (
        <button
          type="button"
          aria-label="Abrir foto del monitoreo"
          className="shrink-0"
          onClick={() => onOpenPhoto(photoUrl)}
        >
          <img
            src={photoUrl}
            alt="Foto del monitoreo"
            loading="lazy"
            width={THUMBNAIL_SIZE}
            height={THUMBNAIL_SIZE}
            className="size-[72px] rounded-md bg-line-subtle object-cover"
          />
        </button>
      )}
      <div className="min-w-0">
        <Capture {...record} />
      </div>
    </li>
  );
}

function ServerHistory({
  history,
  onOpenPhoto,
}: {
  history: FieldHistory;
  onOpenPhoto: (url: string) => void;
}) {
  if (!history.records.length) return <p className="mt-1 text-sm">Sin monitoreos para este lote</p>;

  return (
    <ul aria-label="Historial del servidor" className="mt-1 divide-y divide-line-subtle">
      {history.records.map((record) => (
        <HistoryItem key={record.id} record={record} onOpenPhoto={onOpenPhoto} />
      ))}
    </ul>
  );
}

function PendingList({ records }: { records: PendingRecord[] }) {
  if (!records.length) return <p className="mt-1 text-sm text-muted">Sin cargas pendientes.</p>;

  return (
    <ul aria-label="Pendientes de este dispositivo" className="divide-y divide-line-subtle">
      {records.map((record) => (
        <li key={record.id} className="py-2">
          <Capture {...record} />
          <p className={record.status === 'error' ? 'text-xs text-red-900' : 'text-xs text-amber-900'}>
            {getPendingLabel(record)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function PhotoDialog({ photoUrl, onClose }: { photoUrl?: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (photoUrl) dialogRef.current?.showModal();
  }, [photoUrl]);

  return (
    <dialog ref={dialogRef} aria-label="Foto del monitoreo" onClose={onClose} className={DIALOG_CLASS}>
      <button type="button" className={BUTTON_CLASS} onClick={() => dialogRef.current?.close()}>
        Cerrar foto
      </button>
      {photoUrl && (
        <img
          src={photoUrl}
          alt="Foto del monitoreo ampliada"
          className="mt-2 max-h-[75dvh] w-auto object-contain"
        />
      )}
    </dialog>
  );
}

export default function FieldHistoryPanel({ field, online, revision, onClose, onNewRecord }: Props) {
  const [enlargedPhoto, setEnlargedPhoto] = useState<string>();

  const { history, status, retryFetch } = useFieldHistory(field.id, online, revision);
  const pendingRecords = usePendingRecords(field.id);

  const showCachedTime = history && (!online || status === 'error');

  return (
    <section aria-labelledby="field-history-title" className={PANEL_CLASS}>
      <header className="flex items-start justify-between gap-3 border-b border-line-subtle px-4 py-3">
        <div className="min-w-0">
          <h2 id="field-history-title" className="break-words text-lg font-semibold">
            {field.name}
          </h2>
          <p className="break-words text-sm text-muted">{field.crop}</p>
        </div>
        <button type="button" className={BUTTON_CLASS} onClick={onClose}>
          Cerrar
        </button>
      </header>

      <div className="min-h-0 overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => onNewRecord(field.id)} className={PRIMARY_BUTTON_CLASS}>
          Nueva carga en este lote
        </button>

        <h3 className="text-sm font-semibold">Historial del lote</h3>

        {!online && (
          <p role="status" className="mt-1 text-sm text-muted">
            Sin conexión. El historial requiere conexión para actualizarse.
          </p>
        )}
        {online && status === 'loading' && (
          <p role="status" className="mt-1 text-sm">
            Cargando historial…
          </p>
        )}
        {online && status === 'error' && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-red-900">
              No se pudo actualizar el historial.
            </p>
            <button type="button" className={BUTTON_CLASS} onClick={retryFetch}>
              Reintentar
            </button>
          </div>
        )}
        {showCachedTime && (
          <p className="mt-1 text-xs text-muted">
            Última actualización: <time dateTime={history.updatedAt}>{formatDateTime(history.updatedAt)}</time>
          </p>
        )}

        {history && <ServerHistory history={history} onOpenPhoto={setEnlargedPhoto} />}

        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Pendientes de este dispositivo</h3>
          {pendingRecords && <PendingList records={pendingRecords} />}
        </div>
      </div>

      <PhotoDialog photoUrl={enlargedPhoto} onClose={() => setEnlargedPhoto(undefined)} />
    </section>
  );
}
