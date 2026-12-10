'use client';

import { useState, type FormEvent } from 'react';
import type { FieldPosition, useFieldContext } from '../lib/use-field-context';

const presets = [
  ['Centro de La Loma 1', '-27.2064', '-61.1850', '10'],
  ['Borde La Loma 1 / La Loma 2', '-27.2064', '-61.1799', '30'],
  ['Centro de Callejón', '-27.2060', '-61.1700', '10'],
  ['Centro de Callejón, GPS malo', '-27.2060', '-61.1700', '100'],
  ['Entre lotes, en el camino', '-27.2104', '-61.1750', '10'],
] as const;

const inputs = [
  { key: 'latitude', label: 'Latitud', min: -90, max: 90 },
  { key: 'longitude', label: 'Longitud', min: -180, max: 180 },
  { key: 'accuracy', label: 'Precisión (m)', min: 0 },
] as const;

type Draft = Record<keyof FieldPosition, string>;
type Props = Pick<ReturnType<typeof useFieldContext>,
  'simulationActive' | 'setSimulatedPosition' | 'translationActive' |
  'translationStatus' | 'locating' | 'translateToGps' | 'resetTranslation'> & { hasFields: boolean };

const button = 'rounded-md border border-[#bacbb9] bg-white px-3 py-2 text-sm font-medium hover:bg-[#edf3eb] disabled:opacity-50';

function parsePosition(draft: Draft): FieldPosition | null {
  const { latitude, longitude, accuracy } = draft;
  const lat = Number(latitude);
  const lon = Number(longitude);
  const meters = Number(accuracy);
  if (![latitude, longitude, accuracy].every((value) => value.trim()) ||
      ![lat, lon, meters].every(Number.isFinite) ||
      Math.abs(lat) > 90 || Math.abs(lon) > 180 || meters <= 0) return null;
  return { latitude: lat, longitude: lon, accuracy: meters };
}

export default function DebugPanel(props: Props) {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState('0');
  const [draft, setDraft] = useState<Draft>({ latitude: presets[0][1], longitude: presets[0][2], accuracy: presets[0][3] });
  const [showValidation, setShowValidation] = useState(false);
  const invalid = !parsePosition(draft);

  function update(next: Draft) {
    setDraft(next);
    if (props.simulationActive) {
      const position = parsePosition(next);
      if (position) props.setSimulatedPosition(position);
      setShowValidation(true);
    }
  }

  function toggleSimulation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (props.simulationActive) {
      props.setSimulatedPosition(null);
      setShowValidation(false);
      return;
    }
    const position = parsePosition(draft);
    if (position) props.setSimulatedPosition(position);
    setShowValidation(!position);
  }

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 bottom-[max(2.4rem,env(safe-area-inset-bottom))] z-[600] flex flex-col items-end justify-end gap-2">
      {open && (
        <aside id="debug-panel" aria-label="Panel de depuración" className="pointer-events-auto w-full max-w-sm overflow-auto rounded-lg border border-[#cad6c8] bg-[#f6f8f3] p-4 shadow-lg">
          <h2 className="mb-3 text-sm font-semibold">Panel de depuración</h2>
          <form onSubmit={toggleSimulation} noValidate className="space-y-3">
            <h3 className="text-sm font-medium">Ubicación simulada</h3>
            <label className="block text-xs">
              Punto de prueba
              <select value={preset} className="mt-1 w-full rounded border border-[#bacbb9] bg-white p-2" onChange={(event) => {
                const index = event.target.value;
                setPreset(index);
                if (!index) return;
                const [, latitude, longitude, accuracy] = presets[Number(index)];
                update({ latitude, longitude, accuracy });
              }}>
                <option value="">Personalizado</option>
                {presets.map(([name], index) => <option key={name} value={index}>{name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {inputs.map(({ key, label, ...range }) => (
                <label key={key} className="text-xs">
                  {label}
                  <input type="number" step="any" {...range} value={draft[key]}
                    aria-describedby={showValidation && invalid ? 'simulation-validation' : undefined}
                    className="mt-1 w-full min-w-0 rounded border border-[#bacbb9] bg-white px-2 py-1.5"
                    onChange={(event) => {
                      setPreset('');
                      update({ ...draft, [key]: event.target.value });
                    }}
                  />
                </label>
              ))}
            </div>
            {showValidation && invalid && (
              <p id="simulation-validation" role="alert" className="text-xs text-red-800">
                Ingresá una latitud entre −90 y 90, una longitud entre −180 y 180 y una precisión mayor a 0.
                {props.simulationActive && ' Se sigue usando la última posición simulada válida.'}
              </p>
            )}
            <button type="submit" role="switch" aria-checked={props.simulationActive} aria-label="Ubicación simulada" className={button}>
              {props.simulationActive ? 'Desactivar simulación' : 'Activar simulación'}
            </button>
          </form>
          <section className="mt-4 space-y-2 border-t border-[#cad6c8] pt-3" aria-label="Traslado de lotes">
            <button type="button" className={button} disabled={props.locating || (!props.hasFields && !props.translationActive)}
              onClick={props.translationActive ? props.resetTranslation : props.translateToGps}>
              {props.translationActive ? 'Restaurar lotes originales' : 'Trasladar los lotes a mi ubicación'}
            </button>
            {props.translationStatus && <p role="status" className="text-xs text-[#415445]">{props.translationStatus}</p>}
          </section>
        </aside>
      )}
      <button type="button" aria-expanded={open} aria-controls="debug-panel" onClick={() => setOpen(!open)}
        className="pointer-events-auto rounded-full bg-[#204c34] px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-[#2d6547]">
        {open ? 'Cerrar depuración' : 'Depuración'}
      </button>
    </div>
  );
}
