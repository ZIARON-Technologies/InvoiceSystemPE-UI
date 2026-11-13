import { Injectable, inject } from '@angular/core';

import { AlertService } from './alert.service';

export interface PreguntaConfirmacion {
  titulo: string;
  mensaje: string;
  /** Texto del botón que confirma ("Sí, emitir boleta", "Sí, eliminar"). */
  aceptar: string;
  /** Texto del botón que cancela (por defecto, "Cancelar"). */
  cancelar?: string;
  /** La acción no se puede deshacer: el botón va en rojo. */
  peligro?: boolean;
}

/**
 * Pide confirmación antes de guardar, emitir o cualquier acción (regla del producto: todo proceso se confirma).
 *   if (await confirm.preguntar({ titulo, mensaje, aceptar: 'Sí, eliminar', peligro: true })) { … }
 * La ventana es la de `AlertService.confirm` (SweetAlert2 con el aspecto de la app): abre con el foco en
 * "Sí" (Enter confirma), ← → cambian de botón, Escape cancela y, al cerrar, el foco vuelve a donde estaba.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly alertas = inject(AlertService);

  async preguntar(pregunta: PreguntaConfirmacion): Promise<boolean> {
    const resultado = await this.alertas.confirm(undefined, pregunta.mensaje, pregunta.titulo, {
      aceptar: pregunta.aceptar,
      cancelar: pregunta.cancelar,
      peligro: pregunta.peligro,
    });
    return resultado.isConfirmed;
  }
}
