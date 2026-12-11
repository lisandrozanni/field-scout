'use client';

import { useEffect, useRef, useState, type SubmitEvent, type SyntheticEvent } from 'react';
import type { useFieldContext } from '../../../lib/fields/use-field-context';
import { resizeMonitoringPhoto } from '../../../lib/monitoring/monitoring-photo';
import { pests, saveMonitoringRecord } from '../../../lib/monitoring/monitoring-records';
import MonitoringDialog from './monitoring-dialog';

type Props = Pick<ReturnType<typeof useFieldContext>, 'fields' | 'detectedFieldId' | 'detectionStatus'> & {
  onSaved: () => void;
};

const MAX_COUNT = 50;
const INPUT_CLASS = 'mt-1 block w-full rounded-md border border-control-line bg-white px-3 py-2 text-base text-ink';
const BUTTON_CLASS = 'rounded-md border border-control-line bg-white px-3 py-2 text-sm font-medium';

export default function MonitoringForm({ fields, detectedFieldId, detectionStatus, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const fieldInput = useRef<HTMLSelectElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const writing = useRef(false);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string>();

  useEffect(() => {
    if (photoPreview) return () => URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  function openForm() {
    setConfirmed(false);
    setError('');
    setPhotoPreview(undefined);
    form.current?.reset();
    if (fieldInput.current) fieldInput.current.value = String(detectedFieldId ?? '');
    dialog.current?.showModal();
  }

  function closeForm() {
    if (writing.current) return;
    setPhotoPreview(undefined);
    dialog.current?.close();
  }

  function cancelForm(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    closeForm();
  }

  function removePhoto() {
    if (photoInput.current) photoInput.current.value = '';
    setPhotoPreview(undefined);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing.current) return;

    const data = new FormData(event.currentTarget);
    const fieldId = Number(data.get('fieldId'));
    const pest = pests.find((option) => option === data.get('pest'));
    const count = Number(data.get('count'));

    if (!data.get('fieldId') || !fields.some(({ id }) => id === fieldId) || !pest ||
        !data.get('count') || !Number.isInteger(count) || count < 0 || count > MAX_COUNT) {
      setError('Revisá el lote, la plaga y el conteo antes de guardar.');
      return;
    }

    const capturedAt = new Date().toISOString();
    const file = data.get('photo');
    writing.current = true;
    setSaving(true);
    setError('');
    try {
      let photo: Awaited<ReturnType<typeof resizeMonitoringPhoto>> | undefined;
      if (file instanceof File && file.name) {
        try {
          photo = await resizeMonitoringPhoto(file);
        } catch {
          setError('No se pudo preparar la foto. Quitala o elegí otra.');
          return;
        }
      }

      await saveMonitoringRecord({
        fieldId, pest, count, observation: String(data.get('observation') ?? ''), capturedAt, photo,
      });
      setPhotoPreview(undefined);
      dialog.current?.close();
      setConfirmed(true);
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'QuotaExceededError'
        ? 'No hay espacio suficiente. Podés quitar la foto y volver a intentar.'
        : 'No se pudo guardar el registro en este dispositivo.');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" onClick={openForm}
        className="absolute bottom-[max(2.4rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-[610] rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-hover">
        Nueva carga
      </button>
      {confirmed && (
        <p role="status" className="absolute bottom-[max(5.75rem,calc(env(safe-area-inset-bottom)+3.4rem))] left-3 z-[610] rounded-md bg-brand px-3 py-2 text-sm text-white shadow">
          Registro guardado en este dispositivo.
        </p>
      )}

      <MonitoringDialog ref={dialog} aria-labelledby="monitoring-title" onCancel={cancelForm}>
        <form ref={form} onSubmit={submit} aria-busy={saving}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="monitoring-title" className="text-lg font-semibold">Nueva carga de monitoreo</h2>
            <button type="button" className={BUTTON_CLASS} disabled={saving} onClick={closeForm}>Cerrar</button>
          </div>

          <fieldset disabled={saving} className="space-y-3 text-sm">
            {(detectionStatus === 'ambiguous' || detectionStatus === 'outside') && (
              <p className="rounded-md bg-amber-100 px-3 py-2 text-amber-950">Revisá el lote antes de guardar.</p>
            )}
            <div>
              <label htmlFor="monitoring-field">Lote</label>
              <select id="monitoring-field" ref={fieldInput} name="fieldId" className={INPUT_CLASS} required>
                <option value="">Elegir lote</option>
                {fields.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="monitoring-pest">Plaga</label>
              <select id="monitoring-pest" name="pest" className={INPUT_CLASS} required>
                <option value="">Elegir plaga</option>
                {pests.map((pest) => <option key={pest}>{pest}</option>)}
              </select>
            </div>
            <label className="block">Conteo
              <input name="count" type="number" inputMode="numeric" min={0} max={MAX_COUNT} step={1}
                className={INPUT_CLASS} required />
            </label>
            <div>
              <label htmlFor="monitoring-observation">Observación (opcional)</label>
              <textarea id="monitoring-observation" name="observation" className={INPUT_CLASS} rows={2} />
            </div>
            <div>
              <label htmlFor="monitoring-photo">Foto (opcional)</label>
              <input id="monitoring-photo" name="photo" ref={photoInput} type="file" accept="image/*" capture="environment"
                className="mt-1 block w-full text-sm file:mr-2 file:rounded-md file:border-0 file:bg-control-tint file:px-3 file:py-2"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  setPhotoPreview(file ? URL.createObjectURL(file) : undefined);
                }} />
              {photoPreview && (
                <div className="mt-2 flex items-start gap-3">
                  <img src={photoPreview} alt="Vista previa de la foto" className="max-h-32 max-w-[60%] rounded-md object-contain" />
                  <button type="button" className="text-sm text-muted underline" onClick={removePhoto}>
                    Quitar foto
                  </button>
                </div>
              )}
            </div>
          </fieldset>
          {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
          <button type="submit" disabled={saving}
            className="mt-4 w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {saving ? 'Guardando…' : 'Guardar registro'}
          </button>
        </form>
      </MonitoringDialog>
    </>
  );
}
