'use client';

import dynamic from 'next/dynamic';
import { type ReactNode, useState } from 'react';
import { useFieldsSync } from '../../lib/fields/field-catalog';
import { useFieldContext } from '../../lib/fields/use-field-context';
import { useMonitoringSync } from '../../lib/monitoring/use-monitoring-sync';
import DebugPanel from './debug/debug-panel';
import FieldHistoryPanel from './fields/field-history-panel';
import MonitoringForm from './monitoring/monitoring-form';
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
  children,
}: {
  online: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <header className={STATUS_BAR_CLASS}>
      <div className="flex items-center gap-2">
        <h1 className="font-semibold">Field Scout</h1>
        <span
          aria-hidden="true"
          className={`ml-1 mr-[-3px] size-2 rounded-full ${online === true ? 'bg-status-online' : 'bg-status-offline'}`}
        />
        <span role="status">{getConnectionLabel(online)}</span>
      </div>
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

const precisionFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

function DetectionStatus({ fields, position, detectionStatus, detectedFieldId, candidates }: Pick<
  FieldContext, 'fields' | 'position' | 'detectionStatus' | 'detectedFieldId' | 'candidates'
>) {
  const detected = fields.find(({ id }) => id === detectedFieldId);
  let label = 'Fuera de todo lote';
  if (!position) label = 'Esperando ubicación';
  else if (!fields.length) label = 'No hay lotes disponibles';
  else if (detected) label = `Lote detectado: ${detected.name}`;
  else if (detectionStatus === 'ambiguous') label = 'Ubicación ambigua';

  const candidateNames = detectionStatus === 'ambiguous'
    ? candidates.flatMap((id) => fields.find((field) => field.id === id)?.name ?? [])
    : [];

  return (
    <section aria-label="Detección de lote" className="border-b border-line bg-surface px-4 py-2 text-xs sm:text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p role="status" className="font-semibold text-ink">{label}</p>
        <p className="text-muted">Precisión: {position ? `±${precisionFormat.format(position.accuracy)} m` : '—'}</p>
      </div>
      {candidateNames.length > 0 && <p className="mt-1 text-muted">Posibles lotes: {candidateNames.join(', ')}</p>}
    </section>
  );
}

export default function FieldScout() {
  const { online, fields } = useFieldsSync();
  const context = useFieldContext(fields);
  const { syncing, syncNow } = useMonitoringSync();
  const [historyFieldId, setHistoryFieldId] = useState<number | null>(null);

  const effectiveFields = context.fields;
  const isOnline = online === true;
  const historyField = effectiveFields.find(({ id }) => id === historyFieldId);

  return (
    <main className="flex h-dvh flex-col">
      <StatusBar online={online}>
        <MonitoringQueue fields={effectiveFields} online={isOnline} syncing={syncing} syncNow={syncNow} />
      </StatusBar>

      <ActiveToolsBanner
        simulationActive={context.simulationActive}
        translationActive={context.translationActive}
      />

      <DetectionStatus {...context} />

      <section className="relative isolate min-h-0 flex-1" aria-label="Lotes">
        <FieldMap
          fields={effectiveFields}
          position={context.position}
          locationStatus={context.locationStatus}
          detectedFieldId={context.detectedFieldId}
          onFieldClick={setHistoryFieldId}
        />
        <div className="map-actions pointer-events-none absolute top-3 z-[610] flex items-end justify-between gap-2">
          <MonitoringForm {...context} onSaved={syncNow} />
          <DebugPanel {...context} hasFields={fields.length > 0} />
        </div>
        {historyField && (
          <FieldHistoryPanel
            key={historyField.id}
            field={historyField}
            online={isOnline}
            onClose={() => setHistoryFieldId(null)}
          />
        )}
      </section>
    </main>
  );
}
