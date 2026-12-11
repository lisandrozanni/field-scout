'use client';

import { useEffect, useReducer, useRef } from 'react';
import { detectField, type DetectionResult } from './detect-field';
import type { Field } from './field-catalog';
import type { FieldPosition } from './field-position';

type DetectionState = {
  displayed: DetectionResult | null;
  pending: DetectionResult | null;
  manualFieldId: number | undefined;
};

type DetectionAction =
  | { type: 'reading'; result: DetectionResult | null; fields: readonly Field[] }
  | { type: 'select'; fieldId: number | undefined };

const initialState: DetectionState = { displayed: null, pending: null, manualFieldId: undefined };

function isSameDetection(left: DetectionResult | null, right: DetectionResult) {
  if (!left) return false;

  return left.status === right.status &&
    left.fieldId === right.fieldId &&
    left.candidates.length === right.candidates.length &&
    left.candidates.every((id, index) => id === right.candidates[index]);
}

function updateDetection(state: DetectionState, action: DetectionAction): DetectionState {
  if (action.type === 'select') return { ...state, manualFieldId: action.fieldId };

  const { result, fields } = action;
  const manualFieldId = fields.some(({ id }) => id === state.manualFieldId) ? state.manualFieldId : undefined;
  const displayed = state.displayed?.candidates.every((candidate) => fields.some(({ id }) => id === candidate))
    ? state.displayed : null;

  if (!result) return { displayed: null, pending: null, manualFieldId };
  if (isSameDetection(displayed, result)) return { displayed, pending: null, manualFieldId };
  if (!isSameDetection(state.pending, result)) return { displayed, pending: result, manualFieldId };

  return {
    displayed: result,
    pending: null,
    manualFieldId: result.status === 'assigned' && result.fieldId !== manualFieldId ? undefined : manualFieldId,
  };
}

export function useDetectedField(position: FieldPosition | null, fields: readonly Field[]) {
  const [state, dispatch] = useReducer(updateDetection, initialState);
  const lastReading = useRef<{ position: FieldPosition | null; fields: readonly Field[] } | null>(null);

  useEffect(() => {
    if (lastReading.current?.position === position && lastReading.current.fields === fields) return;
    lastReading.current = { position, fields };
    const result = position
      ? detectField({ lat: position.latitude, lon: position.longitude, accuracy: position.accuracy }, fields)
      : null;
    dispatch({ type: 'reading', result, fields });
  }, [position, fields]);

  function selectField(fieldId: number) {
    const status = state.displayed?.status;
    const allowsManualSelection = status === 'ambiguous' || status === 'outside';
    if (allowsManualSelection && fields.some(({ id }) => id === fieldId)) {
      dispatch({ type: 'select', fieldId });
    }
  }

  return {
    detectionStatus: state.displayed?.status ?? null,
    candidates: state.displayed?.candidates ?? [],
    selectedFieldId: state.manualFieldId ?? state.displayed?.fieldId,
    manualFieldId: state.manualFieldId,
    selectField,
    clearManualField: () => dispatch({ type: 'select', fieldId: undefined }),
    awaitingConfirmation: state.pending !== null,
  };
}
