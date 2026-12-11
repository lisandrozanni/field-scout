'use client';

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
} from 'react';
import type { useFieldContext } from '../../../lib/fields/use-field-context';
import { resizeMonitoringPhoto } from '../../../lib/monitoring/monitoring-photo';
import { pests, saveMonitoringRecord } from '../../../lib/monitoring/monitoring-records';
import {
  getSaveErrorMessage,
  MAX_COUNT,
  validateDraft,
  type Draft,
  type ErrorKey,
  type Errors,
  type Values,
} from '../../../lib/monitoring/monitoring-validation';
import { PhotoPreview, usePhotoSelection } from './photo-selection';
import MonitoringDialog from './monitoring-dialog';

export type MonitoringFormHandle = { openForField: (fieldId: number) => void };

type FieldContext = ReturnType<typeof useFieldContext>;

type Props = Pick<FieldContext, 'fields' | 'selectedFieldId' | 'detectionStatus'> & {
  onSaved: () => void;
  ref?: Ref<MonitoringFormHandle>;
};

const CONFIRMATION_MS = 3500;

const EMPTY_DRAFT: Draft = { fieldId: null, pest: '', count: '', observation: '' };

const PHOTO_PREPARATION_ERROR = 'No se pudo preparar la foto. Quitala o probá con otra imagen.';

const INPUT_CLASS = 'mt-1 block w-full rounded-md border border-control-line bg-white px-3 py-2 text-base text-ink';
const SECONDARY_BUTTON_CLASS = 'rounded-md border border-control-line bg-white px-3 py-2 text-sm font-medium';
const OPEN_BUTTON_CLASS =
  'absolute left-[max(0.75rem,env(safe-area-inset-left))] bottom-[max(2.4rem,env(safe-area-inset-bottom))] z-[610] rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-brand-hover';
const CONFIRMATION_CLASS =
  'absolute bottom-[max(5.75rem,calc(env(safe-area-inset-bottom)+3.4rem))] left-3 z-[610] rounded-md bg-brand px-3 py-2 text-sm text-white shadow';
const FILE_INPUT_CLASS =
  'mt-1 block w-full text-sm file:mr-2 file:rounded-md file:border-0 file:bg-control-tint file:px-3 file:py-2';
const SUBMIT_CLASS =
  'mt-4 w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';

function getDetectionWarning(status: FieldContext['detectionStatus']): string | null {
  if (status === 'ambiguous') return 'La ubicación es ambigua. Revisá el lote antes de guardar.';
  if (status === 'outside') return 'Estás fuera de los lotes. Revisá el lote antes de guardar.';
  return null;
}

function getFieldProps(name: ErrorKey, errors: Errors) {
  const invalid = Boolean(errors[name]);
  return {
    'aria-invalid': invalid ? true : undefined,
    'aria-describedby': invalid ? `monitoring-error-${name}` : undefined,
  };
}

function useTransientFlag(durationMs: number) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setActive(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [active, durationMs]);

  return [active, setActive] as const;
}

function FieldError({ name, errors }: { name: ErrorKey; errors: Errors }) {
  const message = errors[name];
  if (!message) return null;

  return (
    <p id={`monitoring-error-${name}`} role="alert" className="mt-1 text-xs text-red-800">
      {message}
    </p>
  );
}

function Field({
  id,
  label,
  name,
  errors,
  children,
}: {
  id: string;
  label: string;
  name?: ErrorKey;
  errors: Errors;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {children}
      {name && <FieldError name={name} errors={errors} />}
    </div>
  );
}

export default function MonitoringForm({ fields, selectedFieldId, detectionStatus, onSaved, ref }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const writing = useRef(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useTransientFlag(CONFIRMATION_MS);
  const [errors, setErrors] = useState<Errors>({});
  const { photo, inputRef: fileInputRef, select: selectPhoto, clear: clearPhoto } = usePhotoSelection();

  const values: Values = { ...draft, fieldId: draft.fieldId ?? selectedFieldId?.toString() ?? '' };
  const detectionWarning = getDetectionWarning(detectionStatus);

  function clearErrors(...keys: ErrorKey[]) {
    setErrors((current) => {
      const next = { ...current };
      for (const key of keys) next[key] = undefined;
      return next;
    });
  }

  function updateDraft(key: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    clearErrors(key, 'save');
  }

  function openForm(fieldId?: number) {
    if (fieldId !== undefined) setDraft((current) => ({ ...current, fieldId: String(fieldId) }));
    setConfirmed(false);
    dialogRef.current?.showModal();
  }

  useImperativeHandle(ref, () => ({ openForField: openForm }), []);

  function removePhoto() {
    clearPhoto();
    clearErrors('photo', 'save');
  }

  function closeForm() {
    if (writing.current) return;
    removePhoto();
    setErrors({});
    dialogRef.current?.close();
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    closeForm();
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    selectPhoto(file);
    clearErrors('photo', 'save');
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing.current) return;

    const capturedAt = new Date().toISOString();
    const { errors: validation, input } = validateDraft(values, fields);
    setErrors(validation);
    if (!input) return;

    writing.current = true;
    setSaving(true);
    try {
      let resized: Awaited<ReturnType<typeof resizeMonitoringPhoto>> | undefined;
      if (photo) {
        try {
          resized = await resizeMonitoringPhoto(photo.file);
        } catch {
          setErrors({ photo: PHOTO_PREPARATION_ERROR });
          return;
        }
      }

      await saveMonitoringRecord({
        ...input,
        observation: values.observation,
        capturedAt,
        ...(resized && { photo: resized }),
      });

      removePhoto();
      setDraft(EMPTY_DRAFT);
      dialogRef.current?.close();
      setConfirmed(true);
      onSaved();
    } catch (error) {
      setErrors({ save: getSaveErrorMessage(error) });
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => openForm()} className={OPEN_BUTTON_CLASS}>
        Nueva carga
      </button>

      {confirmed && (
        <p role="status" className={CONFIRMATION_CLASS}>
          Registro guardado en este dispositivo.
        </p>
      )}

      <MonitoringDialog ref={dialogRef} aria-labelledby="monitoring-title" onCancel={handleCancel}>
        <form onSubmit={handleSubmit} noValidate aria-busy={saving}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="monitoring-title" className="text-lg font-semibold">
              Nueva carga de monitoreo
            </h2>
            <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={saving} onClick={closeForm}>
              Cerrar
            </button>
          </div>

          <fieldset disabled={saving} className="space-y-3 text-sm">
            {detectionWarning && (
              <p className="rounded-md bg-amber-100 px-3 py-2 text-amber-950">{detectionWarning}</p>
            )}

            <Field id="monitoring-field" label="Lote" name="fieldId" errors={errors}>
              <select
                id="monitoring-field"
                required
                className={INPUT_CLASS}
                value={values.fieldId}
                {...getFieldProps('fieldId', errors)}
                onChange={(event) => updateDraft('fieldId', event.target.value)}
              >
                <option value="">Elegir lote</option>
                {fields.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="monitoring-pest" label="Plaga" name="pest" errors={errors}>
              <select
                id="monitoring-pest"
                required
                className={INPUT_CLASS}
                value={values.pest}
                {...getFieldProps('pest', errors)}
                onChange={(event) => updateDraft('pest', event.target.value)}
              >
                <option value="">Elegir plaga</option>
                {pests.map((pest) => (
                  <option key={pest}>{pest}</option>
                ))}
              </select>
            </Field>

            <Field id="monitoring-count" label="Conteo" name="count" errors={errors}>
              <input
                id="monitoring-count"
                type="number"
                inputMode="numeric"
                min="0"
                max={MAX_COUNT}
                step="1"
                required
                className={INPUT_CLASS}
                value={values.count}
                {...getFieldProps('count', errors)}
                onChange={(event) => updateDraft('count', event.target.value)}
              />
            </Field>

            <Field id="monitoring-observation" label="Observación (opcional)" errors={errors}>
              <textarea
                id="monitoring-observation"
                className={INPUT_CLASS}
                rows={2}
                value={values.observation}
                onChange={(event) => updateDraft('observation', event.target.value)}
              />
            </Field>

            <Field id="monitoring-photo" label="Foto (opcional)" name="photo" errors={errors}>
              <input
                id="monitoring-photo"
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className={FILE_INPUT_CLASS}
                {...getFieldProps('photo', errors)}
                onChange={handlePhotoChange}
              />
              {photo && <PhotoPreview photo={photo} buttonClassName={SECONDARY_BUTTON_CLASS} onRemove={removePhoto} />}
            </Field>
          </fieldset>

          <FieldError name="save" errors={errors} />

          <button type="submit" disabled={saving} className={SUBMIT_CLASS}>
            {saving ? 'Guardando…' : 'Guardar registro'}
          </button>
        </form>
      </MonitoringDialog>
    </>
  );
}
