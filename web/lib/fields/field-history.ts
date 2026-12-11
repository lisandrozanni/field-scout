export type ServerMonitoringRecord = {
  id: string;
  pest: string;
  count: number;
  observation: string | null;
  capturedAt: string;
  photoUrl?: string;
};

export type FieldHistory = {
  fieldId: number;
  updatedAt: string;
  records: ServerMonitoringRecord[];
};

function isValidRecord(record: ServerMonitoringRecord) {
  return record &&
    typeof record.id === 'string' &&
    typeof record.pest === 'string' &&
    Number.isFinite(record.count) &&
    typeof record.capturedAt === 'string' &&
    Number.isFinite(Date.parse(record.capturedAt)) &&
    (record.observation == null || typeof record.observation === 'string') &&
    (record.photoUrl == null || typeof record.photoUrl === 'string');
}

export async function fetchFieldHistory(fieldId: number, signal: AbortSignal): Promise<FieldHistory> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) throw new Error('API no configurada');
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/fields/${fieldId}/monitoring-records`, {
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const records: ServerMonitoringRecord[] = await response.json();
  if (!Array.isArray(records) || !records.every(isValidRecord)) {
    throw new Error('Historial inválido');
  }

  return { fieldId, records, updatedAt: new Date().toISOString() };
}

export function historyPhotoUrl(path: string) {
  if (!process.env.NEXT_PUBLIC_API_URL) return;
  try {
    const url = new URL(path, new URL(process.env.NEXT_PUBLIC_API_URL, window.location.origin));
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch {
    return;
  }
}
