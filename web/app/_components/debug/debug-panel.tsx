'use client';

import { type SubmitEvent, useState, type ChangeEvent } from 'react';
import type { FieldPosition } from '../../../lib/fields/field-position';
import type { useFieldContext } from '../../../lib/fields/use-field-context';

type Draft = Record<keyof FieldPosition, string>;

type Props = Pick<
  ReturnType<typeof useFieldContext>,
  | 'simulationActive'
  | 'setSimulatedPosition'
  | 'translationActive'
  | 'translationStatus'
  | 'locating'
  | 'translateToGps'
  | 'resetTranslation'
> & { hasFields: boolean };

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const CUSTOM_PRESET = '';

const PRESETS: ReadonlyArray<{ name: string; draft: Draft }> = [
  { name: 'Centro de La Loma 1', draft: { latitude: '-27.2064', longitude: '-61.1850', accuracy: '10' } },
  { name: 'Borde La Loma 1 / La Loma 2', draft: { latitude: '-27.2064', longitude: '-61.1799', accuracy: '30' } },
  { name: 'Centro de Callejón', draft: { latitude: '-27.2060', longitude: '-61.1700', accuracy: '10' } },
  { name: 'Centro de Callejón, GPS malo', draft: { latitude: '-27.2060', longitude: '-61.1700', accuracy: '100' } },
  { name: 'Entre lotes, en el camino', draft: { latitude: '-27.2104', longitude: '-61.1750', accuracy: '10' } },
];

const INPUTS = [
  { key: 'latitude', label: 'Latitud', min: -MAX_LATITUDE, max: MAX_LATITUDE },
  { key: 'longitude', label: 'Longitud', min: -MAX_LONGITUDE, max: MAX_LONGITUDE },
  { key: 'accuracy', label: 'Precisión (m)', min: 0 },
] as const;

const BUTTON_CLASS =
  'rounded-md border border-control-line bg-white px-3 py-2 text-sm font-medium hover:bg-control-hover disabled:opacity-50';
const SELECT_CLASS = 'mt-1 w-full rounded border border-control-line bg-white p-2';
const INPUT_CLASS = 'mt-1 w-full min-w-0 rounded border border-control-line bg-white px-2 py-1.5';
const TOGGLE_CLASS =
  'pointer-events-auto rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-hover';

function parsePosition(draft: Draft): FieldPosition | null {
  if (Object.values(draft).some((value) => !value.trim())) return null;

  const latitude = Number(draft.latitude);
  const longitude = Number(draft.longitude);
  const accuracy = Number(draft.accuracy);

  const isValid =
    [latitude, longitude, accuracy].every(Number.isFinite) &&
    Math.abs(latitude) <= MAX_LATITUDE &&
    Math.abs(longitude) <= MAX_LONGITUDE &&
    accuracy > 0;

  return isValid ? { latitude, longitude, accuracy } : null;
}

export default function DebugPanel({
  simulationActive,
  setSimulatedPosition,
  translationActive,
  translationStatus,
  locating,
  translateToGps,
  resetTranslation,
  hasFields,
}: Props) {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState('0');
  const [draft, setDraft] = useState<Draft>(PRESETS[0].draft);
  const [showValidation, setShowValidation] = useState(false);

  const position = parsePosition(draft);
  const invalid = position === null;

  function updateDraft(next: Draft) {
    setDraft(next);
    if (!simulationActive) return;

    const nextPosition = parsePosition(next);
    if (nextPosition) setSimulatedPosition(nextPosition);
    setShowValidation(true);
  }

  function handlePresetChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    setPreset(value);
    if (value === CUSTOM_PRESET) return;
    updateDraft(PRESETS[Number(value)].draft);
  }

  function handleInputChange(key: keyof Draft, value: string) {
    setPreset(CUSTOM_PRESET);
    updateDraft({ ...draft, [key]: value });
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (simulationActive) {
      setSimulatedPosition(null);
      setShowValidation(false);
      return;
    }

    if (position) setSimulatedPosition(position);
    setShowValidation(invalid);
  }

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 bottom-[max(2.4rem,env(safe-area-inset-bottom))] z-[600] flex flex-col items-end justify-end gap-2">
      {open && (
        <aside
          id="debug-panel"
          aria-label="Panel de depuración"
          className="pointer-events-auto w-full max-w-sm overflow-auto rounded-lg border border-line bg-surface p-4 shadow-lg"
        >
          <h2 className="mb-3 text-sm font-semibold">Panel de depuración</h2>

          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <h3 className="text-sm font-medium">Ubicación simulada</h3>

            <label className="block text-xs">
              Punto de prueba
              <select value={preset} className={SELECT_CLASS} onChange={handlePresetChange}>
                <option value={CUSTOM_PRESET}>Personalizado</option>
                {PRESETS.map(({ name }, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              {INPUTS.map(({ key, label, ...range }) => (
                <label key={key} className="text-xs">
                  {label}
                  <input
                    type="number"
                    step="any"
                    {...range}
                    value={draft[key]}
                    aria-describedby={showValidation && invalid ? 'simulation-validation' : undefined}
                    className={INPUT_CLASS}
                    onChange={(event) => handleInputChange(key, event.target.value)}
                  />
                </label>
              ))}
            </div>

            {showValidation && invalid && (
              <p id="simulation-validation" role="alert" className="text-xs text-red-800">
                Ingresá una latitud entre −90 y 90, una longitud entre −180 y 180 y una precisión mayor a 0.
                {simulationActive && ' Se sigue usando la última posición simulada válida.'}
              </p>
            )}

            <button
              type="submit"
              role="switch"
              aria-checked={simulationActive}
              aria-label="Ubicación simulada"
              className={BUTTON_CLASS}
            >
              {simulationActive ? 'Desactivar simulación' : 'Activar simulación'}
            </button>
          </form>

          <section className="mt-4 space-y-2 border-t border-line pt-3" aria-label="Traslado de lotes">
            <button
              type="button"
              className={BUTTON_CLASS}
              disabled={locating || (!hasFields && !translationActive)}
              onClick={translationActive ? resetTranslation : translateToGps}
            >
              {translationActive ? 'Restaurar lotes originales' : 'Trasladar los lotes a mi ubicación'}
            </button>
            {translationStatus && (
              <p role="status" className="text-xs text-muted">
                {translationStatus}
              </p>
            )}
          </section>
        </aside>
      )}

      <button
        type="button"
        aria-expanded={open}
        aria-controls="debug-panel"
        onClick={() => setOpen((current) => !current)}
        className={TOGGLE_CLASS}
      >
        {open ? 'Cerrar depuración' : 'Depuración'}
      </button>
    </div>
  );
}
