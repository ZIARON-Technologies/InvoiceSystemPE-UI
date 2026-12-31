import { Injectable, inject } from '@angular/core';

import { AlertService } from './alert.service';

export interface ConfirmationQuestion {
  title: string;
  message: string;
  /** Texto del botón que confirma ("Sí, emitir boleta", "Sí, eliminar"). */
  accept: string;
  /** Texto del botón que cancela (por defecto, "Cancelar"). */
  cancel?: string;
  /** La acción no se puede deshacer: el botón va en rojo. */
  danger?: boolean;
}

/**
 * Pide confirmación antes de guardar, emitir o cualquier acción (regla del producto: todo proceso se confirma).
 *   if (await confirm.preguntar({ titulo, mensaje, aceptar: 'Sí, eliminar', peligro: true })) { … }
 * La ventana es la de `AlertService.confirm` (SweetAlert2 con el aspecto de la app): abre con el foco en
 * "Sí" (Enter confirma), ← → cambian de botón, Escape cancela y, al cerrar, el foco vuelve a donde estaba.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly alerts = inject(AlertService);

  async ask(question: ConfirmationQuestion): Promise<boolean> {
    const result = await this.alerts.confirm(undefined, question.message, question.title, {
      accept: question.accept,
      cancel: question.cancel,
      danger: question.danger,
    });
    return result.isConfirmed;
  }
}
