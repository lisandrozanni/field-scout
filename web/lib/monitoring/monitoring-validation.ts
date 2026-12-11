import type { Field } from '../fields/field-catalog';
import { pests, type Pest } from './monitoring-records';

export type Draft = { fieldId: string | null; pest: string; count: string; observation: string };
export type Values = Omit<Draft, 'fieldId'> & { fieldId: string };
export type ErrorKey = keyof Draft | 'photo' | 'save';
export type Errors = Partial<Record<ErrorKey, string>>;
type ValidInput = { fieldId: number; pest: Pest; count: number };

export const MAX_COUNT = 50;
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;
const INTEGER_PATTERN = /^-?\d+$/;

const MESSAGES = {
  fieldId: 'Elegí un lote de la lista.',
  pest: 'Elegí una plaga.',
  count: `Ingresá un número entero entre 0 y ${MAX_COUNT}.`,
  quota: 'No hay espacio suficiente para guardar el registro. Podés quitar la foto y volver a intentar.',
  save: 'No se pudo guardar el registro en este dispositivo. El formulario sigue abierto para que puedas reintentar.',
} as const;

export function validateDraft(values: Values, fields: readonly Pick<Field, 'id'>[]): { errors: Errors; input?: ValidInput } {
  const errors: Errors = {};
  const fieldId = Number(values.fieldId);
  const count = Number(values.count);
  const pest = pests.find((item) => item === values.pest);

  const validFieldId =
    values.fieldId !== '' &&
    Number.isInteger(fieldId) &&
    fieldId >= INT32_MIN &&
    fieldId <= INT32_MAX &&
    fields.some(({ id }) => id === fieldId);
  const validCount = INTEGER_PATTERN.test(values.count) && Number.isInteger(count) && count >= 0 && count <= MAX_COUNT;

  if (!validFieldId) errors.fieldId = MESSAGES.fieldId;
  if (!pest) errors.pest = MESSAGES.pest;
  if (!validCount) errors.count = MESSAGES.count;

  if (Object.keys(errors).length || !pest) return { errors };
  return { errors, input: { fieldId, pest, count } };
}

export function getSaveErrorMessage(error: unknown): string {
  const isQuota = error instanceof Error && error.name === 'QuotaExceededError';
  return isQuota ? MESSAGES.quota : MESSAGES.save;
}
