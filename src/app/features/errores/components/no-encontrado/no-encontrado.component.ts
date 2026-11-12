import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconComponent } from '../../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-no-encontrado',
  imports: [RouterLink, IconComponent],
  template: `
    <section class="ui-card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span class="font-mono text-sm tracking-widest text-dim">ERROR 404</span>
      <h2 class="m-0 font-display text-xl font-semibold tracking-tight">
        No encontramos esta página
      </h2>
      <p class="m-0 text-muted">Revisa la dirección o vuelve al inicio.</p>
      <a routerLink="/inicio" class="ui-btn ui-btn-primary"
        ><app-icon name="house" [size]="16" />Ir al inicio</a
      >
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoEncontradoComponent {}
