import { Injectable, inject } from '@angular/core';

import { AlertService, AlertType } from './alert.service';

export type ToastType = 'info' | 'ok' | 'err';

const TYPES: Record<ToastType, AlertType> = { ok: 'success', err: 'error', info: 'info' };

/**
 * Notificaciones breves que no interrumpen (se cierran solas), abajo a la derecha. Para confirmar que algo
 * se hizo ("Boleta emitida") o avisar de un error que no impide seguir.
 * Usa `AlertService.toast` (SweetAlert2 con el aspecto de la app).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly alerts = inject(AlertService);

  show(text: string, type: ToastType = 'info', durationMs = 4500): void {
    void this.alerts.toast(TYPES[type], undefined, '', text, durationMs);
  }
}
