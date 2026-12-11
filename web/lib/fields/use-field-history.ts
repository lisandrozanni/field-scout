'use client';

import { useCallback, useEffect, useState } from 'react';
import { db } from '../db';
import { useLiveQuery } from '../use-live-query';
import { fetchFieldHistory, type FieldHistory } from './field-history';

type HistoryStatus = 'loading' | 'ready' | 'error';

export function useFieldHistory(fieldId: number, online: boolean, revision: number) {
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<HistoryStatus>('loading');
  const [fresh, setFresh] = useState<FieldHistory>();

  const readCachedHistory = useCallback(() => db.fieldHistory.get(fieldId).catch(() => undefined), [fieldId]);
  const cached = useLiveQuery(readCachedHistory);

  useEffect(() => {
    if (!online) return;

    const controller = new AbortController();
    const { signal } = controller;
    setStatus('loading');

    fetchFieldHistory(fieldId, signal)
      .then((history) => {
        if (signal.aborted) return;
        setFresh(history);
        setStatus('ready');
        return db.fieldHistory.put(history).catch(() => undefined);
      })
      .catch(() => {
        if (!signal.aborted) setStatus('error');
      });

    return () => controller.abort();
  }, [fieldId, online, revision, retry]);

  const retryFetch = useCallback(() => setRetry((value) => value + 1), []);

  return { history: fresh ?? cached, status, retryFetch };
}

export function usePendingRecords(fieldId: number) {
  const readPendingRecords = useCallback(
    () =>
      db.monitoringRecords
        .where('fieldId')
        .equals(fieldId)
        .and(({ status }) => status === 'pending' || status === 'error')
        .reverse()
        .sortBy('createdAt'),
    [fieldId],
  );
  return useLiveQuery(readPendingRecords);
}
