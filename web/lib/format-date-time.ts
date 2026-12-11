const formatter = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export function formatDateTime(value: string): string {
  return formatter.format(new Date(value));
}
