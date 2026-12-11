'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { synchronizeMonitoringRecords } from './monitoring-sync';

const INITIAL_RETRY_DELAY_MS = 5_000;
const RETRY_DELAY_FACTOR = 3;
const MAX_RETRY_DELAY_MS = 5 * 60_000;
const HISTORY_CHANNEL_NAME = 'field-scout:monitoring-history';

export function useMonitoringSync() {
  const [syncing, setSyncing] = useState(false);
  const [historyRevisions, setHistoryRevisions] = useState<Record<number, number>>({});
  const runRef = useRef<(() => void) | null>(null);
  const syncNow = useCallback(() => runRef.current?.(), []);

  useEffect(() => {
    let active = true;
    let inProgress = false;
    let requested = false;
    let delay = INITIAL_RETRY_DELAY_MS;
    let timer: number | undefined;

    const channel = typeof BroadcastChannel === 'function'
      ? new BroadcastChannel(HISTORY_CHANNEL_NAME)
      : null;

    function announceSyncedFields(fieldIds: number[]) {
      if (!active) return;
      invalidateHistory(fieldIds);
      channel?.postMessage(fieldIds);
    }

    const invalidateHistory = (fieldIds: number[]) => {
      if (!active) return;
      setHistoryRevisions((previous) => {
        const next = { ...previous };
        for (const id of fieldIds) next[id] = (next[id] ?? 0) + 1;
        return next;
      });
    };
    channel?.addEventListener('message', (event) => {
      if (Array.isArray(event.data)) invalidateHistory(event.data.filter(Number.isInteger));
    });

    function scheduleRetry(delayMs: number) {
      timer = window.setTimeout(run, delayMs);
    }

    function run() {
      if (!active || !navigator.onLine) return;
      if (inProgress) {
        requested = true;
        return;
      }

      window.clearTimeout(timer);
      requested = false;
      inProgress = true;
      setSyncing(true);
      void synchronizeMonitoringRecords({ onSynced: announceSyncedFields })
        .catch(() => 'retry' as const)
        .then((result) => {
          inProgress = false;
          if (!active) return;
          setSyncing(false);

          if (result === 'complete') {
            delay = INITIAL_RETRY_DELAY_MS;
            if (requested) run();
            return;
          }
          if (!navigator.onLine) return;

          if (result === 'busy') {
            scheduleRetry(INITIAL_RETRY_DELAY_MS);
            return;
          }

          if (result === 'retry') {
            scheduleRetry(delay);
            delay = Math.min(delay * RETRY_DELAY_FACTOR, MAX_RETRY_DELAY_MS);
          }
        });
    }

    function pause() {
      window.clearTimeout(timer);
    }

    runRef.current = run;
    window.addEventListener('online', run);
    window.addEventListener('offline', pause);
    run();
    return () => {
      active = false;
      channel?.close();
      runRef.current = null;
      pause();
      window.removeEventListener('online', run);
      window.removeEventListener('offline', pause);
    };
  }, []);

  return { syncing, syncNow, historyRevisions };
}
