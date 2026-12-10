'use client';

import type { useFieldContext } from '../lib/use-field-context';

type Props = Pick<ReturnType<typeof useFieldContext>,
  'fields' | 'position' | 'detectionStatus' | 'candidates' | 'selectedFieldId' |
  'manualFieldId' | 'selectField' | 'clearManualField'>;

const precisionFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

export default function FieldDetection({
  fields, position, detectionStatus, candidates, selectedFieldId, manualFieldId, selectField, clearManualField,
}: Props) {
  const selected = fields.find(({ id }) => id === selectedFieldId);
  const canSelect = fields.length > 0 && (detectionStatus === 'ambiguous' || detectionStatus === 'outside');
  const label = !position ? 'Esperando ubicación' :
    !fields.length ? 'No hay lotes disponibles' :
    detectionStatus === 'assigned' && selected ? `Lote detectado: ${selected.name}` :
    detectionStatus === 'ambiguous' ? 'Ubicación ambigua' :
    detectionStatus === 'outside' ? 'Fuera de todo lote' :
    'Confirmando ubicación…';

  return (
    <section aria-label="Detección de lote" className="border-b border-[#cad6c8] bg-[#f6f8f3] px-4 py-2 text-xs sm:text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p role="status" className="font-semibold text-[#182b20]">{label}</p>
        <p className="text-[#415445]">Precisión: {position ? `±${precisionFormat.format(position.accuracy)} m` : '—'}</p>
      </div>
      {detectionStatus === 'ambiguous' && candidates.length > 0 && (
        <ul aria-label="Lotes candidatos" className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {candidates.map((id) => {
            const field = fields.find((field) => field.id === id);
            return field && (
              <li key={id} className="shrink-0">
                <button type="button" aria-pressed={id === selectedFieldId} onClick={() => selectField(id)}
                  className="rounded-md border border-[#bacbb9] bg-white px-2.5 py-1.5 text-left aria-pressed:border-[#682292] aria-pressed:bg-[#f1e8f5]">
                  {field.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(canSelect || manualFieldId !== undefined) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {canSelect && (
            <label className="flex min-w-0 items-center gap-2">
              <span className="shrink-0">Elegir lote</span>
              <select value={manualFieldId ?? ''} className="min-w-0 rounded-md border border-[#bacbb9] bg-white px-2 py-1.5"
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '') clearManualField();
                  else selectField(Number(value));
                }}>
                <option value="">Seleccionar</option>
                {fields.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>
          )}
          {manualFieldId !== undefined && (
            <>
              {selected && <span className="font-medium text-[#682292]">Selección manual: {selected.name}</span>}
              <button type="button" onClick={clearManualField} className="rounded-md px-2 py-1.5 text-[#415445] underline">
                Limpiar selección
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
