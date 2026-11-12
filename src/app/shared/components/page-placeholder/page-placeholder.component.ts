import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconComponent } from '../icon/icon.component';

/**
 * Pantalla aún no construida. Las rutas del menú apuntan aquí hasta que llegue su etapa;
 * la etapa se indica en la ruta con `data: { etapa: 'Etapa 3' }` (llega por input).
 */
@Component({
  selector: 'app-page-placeholder',
  imports: [RouterLink, IconComponent],
  template: `
    <section class="ui-card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span class="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-text">
        <app-icon name="construction" [size]="28" />
      </span>
      <h2 class="m-0 font-display text-xl font-semibold tracking-tight">
        Estamos construyendo esta pantalla
      </h2>
      <p class="m-0 max-w-md text-muted">
        La opción ya está en el menú para que revises la navegación.
        @if (etapa()) {
          Llega en la <strong class="text-text">{{ etapa() }}</strong> del plan.
        }
      </p>
      <a routerLink="/inicio" class="ui-btn ui-btn-ghost mt-1">
        <app-icon name="arrow-left" [size]="16" />Volver al inicio
      </a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagePlaceholderComponent {
  /** Etapa del plan en la que se construye (viene de `data.etapa` de la ruta). */
  readonly etapa = input<string>();
}
