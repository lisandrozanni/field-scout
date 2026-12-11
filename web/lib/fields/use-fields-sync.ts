'use client';

import { useEffect, useState } from 'react';
import { storedFields, synchronizeFields, type Field } from './field-catalog';

type StoredFields = Awaited<ReturnType<typeof storedFields>>;

const FIELDS_SYNC_TIMEOUT_MS = 8000;

export function useFieldsSync() {
  const [online, setOnline] = useState<boolean>();
  const [fields, setFields] = useState<Field[]>([]);
  const [syncedAt, setSyncedAt] = useState<string>();

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;

    const show = ({ fields, meta }: StoredFields) => {
      if (!active) return;
      setFields(fields);
      setSyncedAt(meta?.syncedAt);
    };

    let queue = storedFields()
      .then(show)
      .catch(() => undefined);

    const refresh = () => {
      setOnline(navigator.onLine);

      if (!navigator.onLine) {
        request?.abort();
        return;
      }

      queue = queue.then(async () => {
        if (!active || !navigator.onLine) return;

        request = new AbortController();
        try {
          const signal = AbortSignal.any([request.signal, AbortSignal.timeout(FIELDS_SYNC_TIMEOUT_MS)]);
          const result = await synchronizeFields(signal);
          if (result) show(result);
        } catch {
          return;
        } finally {
          request = undefined;
        }
      });
    };

    navigator.storage?.persist?.().catch(() => undefined);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    refresh();

    return () => {
      active = false;
      request?.abort();
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);

  return { online, fields, syncedAt };
}
