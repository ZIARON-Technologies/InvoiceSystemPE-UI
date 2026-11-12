import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ConfirmService } from '../../../core/services/ui/confirm.service';
import { ModalComponent } from '../modal/modal.component';

/** Ventana de confirmación de `ConfirmService`. Va una sola vez, en la raíz de la app. */
@Component({
  selector: 'app-confirm',
  imports: [ModalComponent],
  template: `
    @if (servicio.pregunta(); as pregunta) {
      <app-modal
        ancho="sm"
        [titulo]="pregunta.titulo"
        [abierto]="true"
        (abiertoChange)="!$event && servicio.responder(false)"
      >
        <p class="m-0 text-muted">{{ pregunta.mensaje }}</p>
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn-ghost" (click)="servicio.responder(false)">
            Cancelar
          </button>
          <button
            type="button"
            class="ui-btn"
            [class.ui-btn-danger]="pregunta.peligro"
            [class.ui-btn-primary]="!pregunta.peligro"
            (click)="servicio.responder(true)"
          >
            {{ pregunta.aceptar }}
          </button>
        </ng-container>
      </app-modal>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmComponent {
  protected readonly servicio = inject(ConfirmService);
}
