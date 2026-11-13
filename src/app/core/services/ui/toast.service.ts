import { Injectable, inject } from '@angular/core';

import { AlertService, AlertType } from './alert.service';

export type TipoToast = 'info' | 'ok' | 'err';

const TIPOS: Record<TipoToast, AlertType> = { ok: 'success', err: 'error', info: 'info' };

/**
 * Notificaciones breves que no interrumpen (se cierran solas), abajo a la derecha. Para confirmar que algo
 * se hizo ("Boleta emitida") o avisar de un error que no impide seguir.
 * Usa `AlertService.toast` (SweetAlert2 con el aspecto de la app).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly alertas = inject(AlertService);

  mostrar(texto: string, tipo: TipoToast = 'info', duracionMs = 4500): void {
    void this.alertas.toast(TIPOS[tipo], undefined, '', texto, duracionMs);
  }
}
