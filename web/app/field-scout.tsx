'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { storedFields, synchronizeFields, type Field } from '../lib/fields';
import { offlineTileUrl, tileRanges } from '../lib/tiles';

const FieldMap = dynamic(() => import('./field-map'), { ssr: false });
const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export default function FieldScout() {
  const [online, setOnline] = useState<boolean>();
  const [fields, setFields] = useState<Field[]>([]);
  const [syncedAt, setSyncedAt] = useState<string>();

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;
    const show = ({ fields, meta }: Awaited<ReturnType<typeof storedFields>>) => {
      if (!active) return;
      setFields(fields);
      setSyncedAt(meta?.syncedAt);
    };

    let queue = storedFields().then(show).catch(() => undefined);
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
          const result = await synchronizeFields(AbortSignal.any([request.signal, AbortSignal.timeout(8000)]));
          if (result) show(result);
        } catch {
        } finally {
          request = undefined;
        }
      });
    };

    void navigator.storage?.persist?.().catch(() => undefined);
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

  useEffect(() => {
    if (!online || !offlineTileUrl || !('serviceWorker' in navigator)) return;
    const ranges = tileRanges(fields);
    if (!ranges.length) return;
    let active = true;
    void navigator.serviceWorker.ready.then(({ active: worker }) => {
      if (active) worker?.postMessage({ type: 'PRECACHE_FIELD_TILES', ranges });
    });
    return () => { active = false; };
  }, [fields, online]);

  return (
    <main className="flex h-dvh flex-col">
      <header className="status-bar flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#cad6c8] bg-[#f6f8f3] pb-2.5 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <h1 className="font-semibold">Field Scout</h1>
          <span aria-hidden="true" className={`size-2 rounded-full ${online === true ? 'bg-[#2d7544]' : 'bg-[#a1680b]'}`} />
          <span role="status">{online === undefined ? 'Conexión…' : online ? 'Online' : 'Offline'}</span>
        </div>
        <p className="text-[#415445]">
          Lotes: {syncedAt ? <time dateTime={syncedAt}>{dateFormat.format(new Date(syncedAt))}</time> : 'sin sincronizar'}
        </p>
      </header>
      <section className="relative isolate min-h-0 flex-1" aria-label="Lotes">
        <FieldMap fields={fields} />
      </section>
    </main>
  );
}
