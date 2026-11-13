/**
 * Fechas "de calendario" (YYYY-MM-DD) en hora de Perú: la fecha de emisión y las de vencimiento se cuentan en Perú
 * aunque la computadora esté en otra zona horaria.
 */

const FORMATO_ISO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Hoy en Perú, como `2026-11-13`. */
export function hoyPeru(ahora = new Date()): string {
  return FORMATO_ISO.format(ahora);
}

/** Suma (o resta) días a una fecha `YYYY-MM-DD`. */
export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const resultado = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return resultado.toISOString().slice(0, 10);
}

/** `2026-11-13` → `13/11/2026`. */
export function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
}
