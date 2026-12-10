'use client';

import { useEffect, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from 'react';
import type { useFieldContext } from '../lib/use-field-context';
import { resizeMonitoringPhoto } from '../lib/monitoring-photo';
import { pests, saveMonitoringRecord } from '../lib/monitoring-records';

export type MonitoringFormHandle = { openForField: (fieldId: number) => void };

type Props = Pick<ReturnType<typeof useFieldContext>, 'fields' | 'selectedFieldId' | 'detectionStatus'> & {
  onSaved: () => void;
  ref?: Ref<MonitoringFormHandle>;
};
type Draft = { fieldId: string | null; pest: string; count: string; observation: string };
type ErrorKey = keyof Draft | 'photo' | 'save';

const emptyDraft: Draft = { fieldId: null, pest: '', count: '', observation: '' };
const inputClass = 'mt-1 block w-full rounded-md border border-[#bacbb9] bg-white px-3 py-2 text-base text-[#182b20]';
const secondaryButton = 'rounded-md border border-[#bacbb9] bg-white px-3 py-2 text-sm font-medium';

function FieldError({ name, errors }: { name: ErrorKey; errors: Partial<Record<ErrorKey, string>> }) {
  return errors[name] && <p id={`monitoring-error-${name}`} role="alert" className="mt-1 text-xs text-red-800">{errors[name]}</p>;
}

export default function MonitoringForm({ fields, selectedFieldId, detectionStatus, onSaved, ref }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const writing = useRef(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({});
  const values = { ...draft, fieldId: draft.fieldId ?? selectedFieldId?.toString() ?? '' };

  useEffect(() => {
    return () => { if (photo) URL.revokeObjectURL(photo.url); };
  }, [photo]);

  useEffect(() => {
    if (!confirmed) return;
    const timer = window.setTimeout(() => setConfirmed(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmed]);

  function update(key: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, save: undefined }));
  }

  useImperativeHandle(ref, () => ({ openForField: openForm }), []);

  function openForm(fieldId?: number) {
    if (fieldId !== undefined) setDraft((current) => ({ ...current, fieldId: String(fieldId) }));
    setConfirmed(false);
    dialog.current?.showModal();
  }

  function removePhoto() {
    setPhoto(undefined);
    if (fileInput.current) fileInput.current.value = '';
    setErrors((current) => ({ ...current, photo: undefined, save: undefined }));
  }

  function closeForm() {
    if (writing.current) return;
    removePhoto();
    setErrors({});
    dialog.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing.current) return;
    const capturedAt = new Date().toISOString();
    const fieldId = Number(values.fieldId);
    const count = Number(values.count);
    const pest = pests.find((item) => item === values.pest);
    const validation: Partial<Record<ErrorKey, string>> = {};
    if (values.fieldId === '' || !Number.isInteger(fieldId) || fieldId < -2147483648 ||
        fieldId > 2147483647 || !fields.some(({ id }) => id === fieldId)) {
      validation.fieldId = 'Elegí un lote de la lista.';
    }
    if (!pest) validation.pest = 'Elegí una plaga.';
    if (!/^-?\d+$/.test(values.count) || !Number.isInteger(count) || count < 0 || count > 50) {
      validation.count = 'Ingresá un número entero entre 0 y 50.';
    }
    setErrors(validation);
    if (Object.keys(validation).length || !pest) return;

    writing.current = true;
    setSaving(true);
    try {
      let resized: Awaited<ReturnType<typeof resizeMonitoringPhoto>> | undefined;
      if (photo) {
        try {
          resized = await resizeMonitoringPhoto(photo.file);
        } catch {
          setErrors({ photo: 'No se pudo preparar la foto. Quitala o probá con otra imagen.' });
          return;
        }
      }
      await saveMonitoringRecord({
        fieldId, pest, count, observation: values.observation, capturedAt,
        ...(resized && { photo: resized }),
      });
      removePhoto();
      setDraft(emptyDraft);
      dialog.current?.close();
      setConfirmed(true);
      onSaved();
    } catch (error) {
      const quota = error instanceof Error && error.name === 'QuotaExceededError';
      setErrors({ save: quota
        ? 'No hay espacio suficiente para guardar el registro. Podés quitar la foto y volver a intentar.'
        : 'No se pudo guardar el registro en este dispositivo. El formulario sigue abierto para que puedas reintentar.' });
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  function fieldProps(name: ErrorKey) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `monitoring-error-${name}` : undefined,
    };
  }

  return (
    <>
      <button type="button" onClick={() => openForm()}
        className="absolute left-[max(0.75rem,env(safe-area-inset-left))] bottom-[max(2.4rem,env(safe-area-inset-bottom))] z-[610] rounded-full bg-[#204c34] px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-[#2d6547]">
        Nueva carga
      </button>
      {confirmed && (
        <p role="status" className="absolute bottom-[max(5.75rem,calc(env(safe-area-inset-bottom)+3.4rem))] left-3 z-[610] rounded-md bg-[#204c34] px-3 py-2 text-sm text-white shadow">
          Registro guardado en este dispositivo.
        </p>
      )}
      <dialog ref={dialog} aria-labelledby="monitoring-title" onCancel={(event) => { event.preventDefault(); closeForm(); }}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto m-0 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-xl bg-[#f6f8f3] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#182b20] shadow-xl backdrop:bg-black/40 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-xl">
        <form onSubmit={submit} noValidate aria-busy={saving}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="monitoring-title" className="text-lg font-semibold">Nueva carga de monitoreo</h2>
            <button type="button" className={secondaryButton} disabled={saving} onClick={closeForm}>Cerrar</button>
          </div>
          <fieldset disabled={saving} className="space-y-3 text-sm">
            {(detectionStatus === 'ambiguous' || detectionStatus === 'outside') && (
              <p className="rounded-md bg-amber-100 px-3 py-2 text-amber-950">
                {detectionStatus === 'ambiguous' ? 'La ubicación es ambigua.' : 'Estás fuera de los lotes.'} Revisá el lote antes de guardar.
              </p>
            )}
            <div>
              <label htmlFor="monitoring-field">Lote</label>
              <select id="monitoring-field" required className={inputClass} value={values.fieldId}
                {...fieldProps('fieldId')} onChange={(event) => update('fieldId', event.target.value)}>
                <option value="">Elegir lote</option>
                {fields.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <FieldError name="fieldId" errors={errors} />
            </div>
            <div>
              <label htmlFor="monitoring-pest">Plaga</label>
              <select id="monitoring-pest" required className={inputClass} value={values.pest}
                {...fieldProps('pest')} onChange={(event) => update('pest', event.target.value)}>
                <option value="">Elegir plaga</option>
                {pests.map((pest) => <option key={pest}>{pest}</option>)}
              </select>
              <FieldError name="pest" errors={errors} />
            </div>
            <div>
              <label htmlFor="monitoring-count">Conteo</label>
              <input id="monitoring-count" type="number" inputMode="numeric" min="0" max="50" step="1"
                required className={inputClass} value={values.count} {...fieldProps('count')}
                onChange={(event) => update('count', event.target.value)} />
              <FieldError name="count" errors={errors} />
            </div>
            <div>
              <label htmlFor="monitoring-observation">Observación (opcional)</label>
              <textarea id="monitoring-observation" className={inputClass} rows={2} value={values.observation}
                onChange={(event) => update('observation', event.target.value)} />
            </div>
            <div>
              <label htmlFor="monitoring-photo">Foto (opcional)</label>
              <input id="monitoring-photo" ref={fileInput} type="file" accept="image/*" capture="environment"
                className="mt-1 block w-full text-sm file:mr-2 file:rounded-md file:border-0 file:bg-[#dbe9da] file:px-3 file:py-2"
                {...fieldProps('photo')} onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setPhoto({ file, url: URL.createObjectURL(file) });
                  setErrors((current) => ({ ...current, photo: undefined, save: undefined }));
                }} />
              {photo && (
                <div className="mt-2 flex items-start gap-3">
                  <img src={photo.url} alt="Vista previa de la foto" className="max-h-32 max-w-[60%] rounded-md object-contain" />
                  <button type="button" className={secondaryButton} onClick={removePhoto}>Quitar foto</button>
                </div>
              )}
              <FieldError name="photo" errors={errors} />
            </div>
          </fieldset>
          <FieldError name="save" errors={errors} />
          <button type="submit" disabled={saving}
            className="mt-4 w-full rounded-md bg-[#204c34] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {saving ? 'Guardando…' : 'Guardar registro'}
          </button>
        </form>
      </dialog>
    </>
  );
}
