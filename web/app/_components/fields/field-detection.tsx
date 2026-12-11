'use client';

import { useMemo, type ChangeEvent } from 'react';
import type { useFieldContext } from '../../../lib/fields/use-field-context';

type FieldContext = ReturnType<typeof useFieldContext>;

type Props = Pick<
  FieldContext,
  | 'fields'
  | 'position'
  | 'detectionStatus'
  | 'candidates'
  | 'selectedFieldId'
  | 'manualFieldId'
  | 'selectField'
  | 'clearManualField'
>;

type Field = Props['fields'][number];

const precisionFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

const CANDIDATE_CLASS =
  'rounded-md border border-control-line bg-white px-2.5 py-1.5 text-left aria-pressed:border-accent aria-pressed:bg-accent-surface';
const SELECT_CLASS = 'min-w-0 rounded-md border border-control-line bg-white px-2 py-1.5';
const CLEAR_CLASS = 'rounded-md px-2 py-1.5 text-muted underline';

function getStatusLabel(
  hasPosition: boolean,
  hasFields: boolean,
  status: Props['detectionStatus'],
  selected: Field | undefined,
): string {
  if (!hasPosition) return 'Esperando ubicación';
  if (!hasFields) return 'No hay lotes disponibles';
  if (status === 'assigned' && selected) return `Lote detectado: ${selected.name}`;
  if (status === 'ambiguous') return 'Ubicación ambigua';
  if (status === 'outside') return 'Fuera de todo lote';
  return 'Confirmando ubicación…';
}

function CandidateList({
  candidates,
  selectedFieldId,
  onSelect,
}: {
  candidates: Field[];
  selectedFieldId: Props['selectedFieldId'];
  onSelect: Props['selectField'];
}) {
  return (
    <ul aria-label="Lotes candidatos" className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
      {candidates.map(({ id, name }) => (
        <li key={id} className="shrink-0">
          <button
            type="button"
            aria-pressed={id === selectedFieldId}
            onClick={() => onSelect(id)}
            className={CANDIDATE_CLASS}
          >
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}

function ManualSelection({
  fields,
  canSelect,
  manualFieldId,
  selected,
  onSelect,
  onClear,
}: {
  fields: Field[];
  canSelect: boolean;
  manualFieldId: Props['manualFieldId'];
  selected: Field | undefined;
  onSelect: Props['selectField'];
  onClear: Props['clearManualField'];
}) {
  const hasManualSelection = manualFieldId !== undefined;

  function handleSelectChange(event: ChangeEvent<HTMLSelectElement>) {
    const { value } = event.target;
    if (value === '') onClear();
    else onSelect(Number(value));
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      {canSelect && (
        <label className="flex min-w-0 items-center gap-2">
          <span className="shrink-0">Elegir lote</span>
          <select value={manualFieldId ?? ''} className={SELECT_CLASS} onChange={handleSelectChange}>
            <option value="">Seleccionar</option>
            {fields.map(({ id, name }) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {hasManualSelection && (
        <>
          {selected && <span className="font-medium text-accent">Selección manual: {selected.name}</span>}
          <button type="button" onClick={onClear} className={CLEAR_CLASS}>
            Limpiar selección
          </button>
        </>
      )}
    </div>
  );
}

export default function FieldDetection({
  fields,
  position,
  detectionStatus,
  candidates,
  selectedFieldId,
  manualFieldId,
  selectField,
  clearManualField,
}: Props) {
  const fieldsById = useMemo(() => new Map(fields.map((field) => [field.id, field])), [fields]);

  const selected = selectedFieldId === undefined ? undefined : fieldsById.get(selectedFieldId);
  const candidateFields = candidates.flatMap((id) => fieldsById.get(id) ?? []);

  const isAmbiguous = detectionStatus === 'ambiguous';
  const canSelect = fields.length > 0 && (isAmbiguous || detectionStatus === 'outside');
  const showManualSection = canSelect || manualFieldId !== undefined;

  const label = getStatusLabel(Boolean(position), fields.length > 0, detectionStatus, selected);
  const precision = position ? `±${precisionFormat.format(position.accuracy)} m` : '—';

  return (
    <section
      aria-label="Detección de lote"
      className="border-b border-line bg-surface px-4 py-2 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p role="status" className="font-semibold text-ink">
          {label}
        </p>
        <p className="text-muted">Precisión: {precision}</p>
      </div>

      {isAmbiguous && candidateFields.length > 0 && (
        <CandidateList candidates={candidateFields} selectedFieldId={selectedFieldId} onSelect={selectField} />
      )}

      {showManualSection && (
        <ManualSelection
          fields={fields}
          canSelect={canSelect}
          manualFieldId={manualFieldId}
          selected={selected}
          onSelect={selectField}
          onClear={clearManualField}
        />
      )}
    </section>
  );
}
