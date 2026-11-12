import { Injectable, signal } from '@angular/core';

export interface PreguntaConfirmacion {
  titulo: string;
  mensaje: string;
  /** Texto del botón que confirma ("Quitar acceso", "Eliminar"). */
  aceptar: string;
  /** La acción no se puede deshacer: el botón va en rojo. */
  peligro?: boolean;
}

/**
 * Pide confirmación antes de una acción delicada, con una ventana propia (no el `confirm` del navegador).
 *   if (await confirm.preguntar({ titulo, mensaje, aceptar: 'Eliminar', peligro: true })) { … }
 * La ventana la pinta `<app-confirm />`, una sola vez en la raíz de la app.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly pregunta = signal<PreguntaConfirmacion | null>(null);
  private resolver: ((respuesta: boolean) => void) | null = null;

  preguntar(pregunta: PreguntaConfirmacion): Promise<boolean> {
    this.resolver?.(false);
    this.pregunta.set(pregunta);
    return new Promise((resolve) => (this.resolver = resolve));
  }

  responder(respuesta: boolean): void {
    this.resolver?.(respuesta);
    this.resolver = null;
    this.pregunta.set(null);
  }
}
