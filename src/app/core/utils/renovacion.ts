import type { EstadoPlan } from '../services/api/suscripcion.api';
import { fechaCorta, hoyPeru } from './fechas';

/** Desde cuántos días antes del fin del período se avisa que el plan está por vencer (igual que los correos). */
export const DIAS_AVISO_RENOVACION = 7;

/** La API guarda los vencimientos en UTC; algunas fechas llegan sin la zona y se leen como UTC. */
function comoUtc(fecha: string): string {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(fecha) ? fecha : `${fecha}Z`;
}

/**
 * Días calendario (en hora de Perú) que faltan para que termine el período pagado; 0 es "vence hoy". Devuelve `null`
 * si el plan no está activo o no tiene fecha de fin.
 */
export function diasParaVencer(plan: EstadoPlan | null, ahora = new Date()): number | null {
  if (!plan || plan.estado !== 'Activa' || !plan.fechaFin) {
    return null;
  }
  const fin = Date.parse(hoyPeru(new Date(comoUtc(plan.fechaFin))));
  const hoy = Date.parse(hoyPeru(ahora));
  return Math.round((fin - hoy) / 86_400_000);
}

/** Indica si corresponde mostrar el aviso de renovación. */
export function avisarRenovacion(dias: number | null): dias is number {
  return dias !== null && dias >= 0 && dias <= DIAS_AVISO_RENOVACION;
}

/** Texto corto del vencimiento: "vence hoy", "vence mañana" o "vence en N días". */
export function textoVencimiento(dias: number): string {
  if (dias <= 0) {
    return 'vence hoy';
  }
  return dias === 1 ? 'vence mañana' : `vence en ${dias} días`;
}

/** Fecha de fin del período en hora de Perú, como `dd/mm/aaaa`. */
export function fechaVencimiento(fecha: string): string {
  return fechaCorta(hoyPeru(new Date(comoUtc(fecha))));
}
