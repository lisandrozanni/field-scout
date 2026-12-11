'use client';

import dynamic from 'next/dynamic';
import { type ReactNode, useRef, useState } from 'react';
import { formatDateTime } from '../../lib/format-date-time';
import { useFieldsSync } from '../../lib/fields/use-fields-sync';
import { useTilePrecache } from '../../lib/map/use-tile-precache';
import { useFieldContext } from '../../lib/fields/use-field-context';
import { useMonitoringSync } from '../../lib/monitoring/use-monitoring-sync';
import DebugPanel from './debug/debug-panel';
import FieldDetection from './fields/field-detection';
import FieldHistoryPanel from './fields/field-history-panel';
import MonitoringForm, { type MonitoringFormHandle } from './monitoring/monitoring-form';
import MonitoringQueue from './monitoring/monitoring-queue';

const FieldMap = dynamic(() => import('./fields/field-map'), { ssr: false });

type FieldContext = ReturnType<typeof useFieldContext>;

const STATUS_BAR_CLASS =
  'status-bar flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-surface pb-2.5 text-xs sm:text-sm';
const TOOLS_BANNER_CLASS =
  'flex flex-wrap gap-x-4 gap-y-1 border-b border-amber-300 bg-amber-100 px-4 py-1.5 text-xs font-semibold text-amber-950';

function getConnectionLabel(online: boolean | undefined): string {
  if (online === undefined) return 'Conexión…';
  return online ? 'Online' : 'Offline';
}

function StatusBar({
  online,
  syncedAt,
  children,
}: {
  online: boolean | undefined;
  syncedAt: string | undefined;
  children: ReactNode;
}) {
  return (
    <header className={STATUS_BAR_CLASS}>
      <div className="flex items-center gap-2">
        <h1 className="font-semibold">Field Scout</h1>
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${online === true ? 'bg-status-online' : 'bg-status-offline'}`}
        />
        <span role="status">{getConnectionLabel(online)}</span>
      </div>
      <p className="text-muted">
        Lotes:{' '}
        {syncedAt ? <time dateTime={syncedAt}>{formatDateTime(syncedAt)}</time> : 'sin sincronizar'}
      </p>
      {children}
    </header>
  );
}

function ActiveToolsBanner({
  simulationActive,
  translationActive,
}: Pick<FieldContext, 'simulationActive' | 'translationActive'>) {
  if (!simulationActive && !translationActive) return null;

  return (
    <div role="status" className={TOOLS_BANNER_CLASS}>
      {simulationActive && <span>Ubicación simulada activa</span>}
      {translationActive && <span>Lotes trasladados</span>}
    </div>
  );
}

export default function FieldScout() {
  const { online, fields, syncedAt } = useFieldsSync();
  const context = useFieldContext(fields);
  const { syncing, syncNow, historyRevisions } = useMonitoringSync();
  const [historyFieldId, setHistoryFieldId] = useState<number | null>(null);
  const formRef = useRef<MonitoringFormHandle>(null);

  const effectiveFields = context.fields;
  const isOnline = online === true;
  const historyField = effectiveFields.find(({ id }) => id === historyFieldId);

  useTilePrecache(effectiveFields, online);

  function handleNewRecord(id: number) {
    setHistoryFieldId(null);
    formRef.current?.openForField(id);
  }

  return (
    <main className="flex h-dvh flex-col">
      <StatusBar online={online} syncedAt={syncedAt}>
        <MonitoringQueue fields={effectiveFields} online={isOnline} syncing={syncing} syncNow={syncNow} />
      </StatusBar>

      <ActiveToolsBanner
        simulationActive={context.simulationActive}
        translationActive={context.translationActive}
      />

      <FieldDetection {...context} />

      <section className="relative isolate min-h-0 flex-1" aria-label="Lotes">
        <FieldMap
          fields={effectiveFields}
          position={context.position}
          locationStatus={context.locationStatus}
          selectedFieldId={context.selectedFieldId}
          onFieldClick={setHistoryFieldId}
        />
        <DebugPanel {...context} hasFields={fields.length > 0} />
        <MonitoringForm {...context} onSaved={syncNow} ref={formRef} />
        {historyField && (
          <FieldHistoryPanel
            key={historyField.id}
            field={historyField}
            online={isOnline}
            revision={historyRevisions[historyField.id] ?? 0}
            onClose={() => setHistoryFieldId(null)}
            onNewRecord={handleNewRecord}
          />
        )}
      </section>
    </main>
  );
}
