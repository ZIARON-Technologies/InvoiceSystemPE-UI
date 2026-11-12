import { Injectable, signal } from '@angular/core';

export type TipoToast = 'info' | 'ok' | 'err';

export interface Toast {
  id: number;
  tipo: TipoToast;
  texto: string;
}

/**
 * Notificaciones breves que no interrumpen (se cierran solas). Para confirmar que algo se hizo
 * ("Ahora trabajas con…") o avisar de un error que no impide seguir.
 * Las pinta `<app-toasts />`, que está una sola vez en la raíz de la app.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private siguienteId = 1;
  readonly toasts = signal<Toast[]>([]);

  mostrar(texto: string, tipo: TipoToast = 'info', duracionMs = 4500): void {
    const id = this.siguienteId++;
    this.toasts.update((lista) => [...lista, { id, tipo, texto }]);
    setTimeout(() => this.cerrar(id), duracionMs);
  }

  cerrar(id: number): void {
    this.toasts.update((lista) => lista.filter((t) => t.id !== id));
  }
}
