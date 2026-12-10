'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { synchronizeMonitoringRecords } from './monitoring-sync';

const initialDelay = 5_000;
const maxDelay = 5 * 60_000;

export function useMonitoringSync() {
  const [syncing, setSyncing] = useState(false);
  const runRef = useRef<(() => void) | null>(null);
  const syncNow = useCallback(() => runRef.current?.(), []);

  useEffect(() => {
    let active = true;
    let inProgress = false;
    let requested = false;
    let delay = initialDelay;
    let timer: number | undefined;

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
      void synchronizeMonitoringRecords().catch(() => 'retry' as const).then((result) => {
        inProgress = false;
        if (!active) return;
        setSyncing(false);

        if (result === 'complete') {
          delay = initialDelay;
          if (requested) run();
        } else if (navigator.onLine && result === 'retry') {
          timer = window.setTimeout(run, delay);
          delay = Math.min(delay * 3, maxDelay);
        } else if (navigator.onLine && result === 'busy') {
          timer = window.setTimeout(run, initialDelay);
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
      runRef.current = null;
      pause();
      window.removeEventListener('online', run);
      window.removeEventListener('offline', pause);
    };
  }, []);

  return { syncing, syncNow };
}
