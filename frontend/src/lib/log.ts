export function logEvent(message: string, fields?: Record<string, string | number>): void {
  if (import.meta.env.DEV) console.info('[mycalendar]', message, fields ?? '');
}
