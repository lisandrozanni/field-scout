'use client';

import { useEffect } from 'react';
import type { Field } from '../fields/field-catalog';
import { offlineTileUrl, PRECACHE_MESSAGE_TYPE, tileRanges } from './tiles';

export function useTilePrecache(fields: Field[], online: boolean | undefined) {
  useEffect(() => {
    if (!online || !offlineTileUrl || !('serviceWorker' in navigator)) return;

    const ranges = tileRanges(fields);
    if (!ranges.length) return;

    let active = true;
    navigator.serviceWorker.ready.then(({ active: worker }) => {
      if (active) worker?.postMessage({ type: PRECACHE_MESSAGE_TYPE, ranges });
    });

    return () => {
      active = false;
    };
  }, [fields, online]);
}
