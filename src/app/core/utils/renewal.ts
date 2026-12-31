import type { PlanStatus } from '../services/api/subscription.api';
import { shortDate, peruToday } from './dates';

import { tx } from '../i18n/tx';
/** Desde cuántos días antes del fin del período se avisa que el plan está por vencer (igual que los correos). */
export const RENEWAL_NOTICE_DAYS = 7;

/** La API guarda los vencimientos en UTC; algunas fechas llegan sin la zona y se leen como UTC. */
function asUtc(date: string): string {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(date) ? date : `${date}Z`;
}

/**
 * Días calendario (en hora de Perú) que faltan para que termine el período pagado; 0 es "vence hoy". Devuelve `null`
 * si el plan no está activo o no tiene fecha de fin.
 */
export function daysForExpire(plan: PlanStatus | null, now = new Date()): number | null {
  if (!plan || plan.status !== 'Active' || !plan.endDate) {
    return null;
  }
  const end = Date.parse(peruToday(new Date(asUtc(plan.endDate))));
  const today = Date.parse(peruToday(now));
  return Math.round((end - today) / 86_400_000);
}

/** Indica si corresponde mostrar el aviso de renovación. */
export function notifyRenewal(days: number | null): days is number {
  return days !== null && days >= 0 && days <= RENEWAL_NOTICE_DAYS;
}

/** Texto corto del vencimiento: "vence hoy", "vence mañana" o "vence en N días". */
export function expirationText(days: number): string {
  if (days <= 0) {
    return tx('core.expiresToday');
  }
  return days === 1 ? tx('core.expiresTomorrow') : tx('core.expiresDays', { days: days });
}

/** Fecha de fin del período en hora de Perú, como `dd/mm/aaaa`. */
export function dueDate(date: string): string {
  return shortDate(peruToday(new Date(asUtc(date))));
}
