import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ToastService } from '../../../core/services/ui/toast.service';
import { IconComponent } from '../icon/icon.component';

/** Pinta las notificaciones de `ToastService`. Va una sola vez, en la raíz de la app. */
@Component({
  selector: 'app-toasts',
  imports: [IconComponent],
  template: `
    <div class="ui-toasts" role="status" aria-live="polite">
      @for (toast of servicio.toasts(); track toast.id) {
        <div class="ui-toast" [class]="'ui-toast is-' + toast.tipo">
          <app-icon
            [name]="
              toast.tipo === 'ok' ? 'circle-check' : toast.tipo === 'err' ? 'circle-alert' : 'info'
            "
            [size]="17"
          />
          <span class="min-w-0 flex-1">{{ toast.texto }}</span>
          <button
            type="button"
            class="-m-1 grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-dim hover:bg-surface-2 hover:text-text"
            aria-label="Cerrar aviso"
            (click)="servicio.cerrar(toast.id)"
          >
            <app-icon name="x" [size]="15" />
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastsComponent {
  protected readonly servicio = inject(ToastService);
}
