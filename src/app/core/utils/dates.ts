/**
 * Fechas "de calendario" (YYYY-MM-DD) en hora de Perú: la fecha de emisión y las de vencimiento se cuentan en Perú
 * aunque la computadora esté en otra zona horaria.
 */

const ISO_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Hoy en Perú, como `2026-11-13`. */
export function peruToday(now = new Date()): string {
  return ISO_FORMAT.format(now);
}

/** Suma (o resta) días a una fecha `YYYY-MM-DD`. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return result.toISOString().slice(0, 10);
}

/** `2026-11-13` → `13/11/2026`. */
export function shortDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
