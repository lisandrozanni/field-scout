'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { synchronizeMonitoringRecords } from './monitoring-sync';

export function useMonitoringSync() {
  const [syncing, setSyncing] = useState(false);
  const runRef = useRef<(() => void) | null>(null);
  const syncNow = useCallback(() => runRef.current?.(), []);

  useEffect(() => {
    let active = true;
    let inProgress = false;
    let requested = false;

    function run() {
      if (!active || !navigator.onLine) return;
      if (inProgress) {
        requested = true;
        return;
      }

      requested = false;
      inProgress = true;
      setSyncing(true);
      synchronizeMonitoringRecords()
        .catch(() => undefined)
        .finally(() => {
          inProgress = false;
          if (!active) return;
          setSyncing(false);
          if (requested) run();
        });
    }

    runRef.current = run;
    window.addEventListener('online', run);
    run();
    return () => {
      active = false;
      runRef.current = null;
      window.removeEventListener('online', run);
    };
  }, []);

  return { syncing, syncNow };
}
