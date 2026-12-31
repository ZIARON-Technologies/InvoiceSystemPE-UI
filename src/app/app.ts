import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ReautenticacionService } from './core/services/auth/reautenticacion.service';
import { PageService } from './core/services/ui/page.service';
import { ThemeService } from './core/services/ui/theme.service';
import { ReautenticacionComponent } from './shared/components/reautenticacion/reautenticacion.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ReautenticacionComponent],
  // La línea superior con el degradado de la marca va en toda la app (también sin sesión).
  template: `
    <div class="app-topline" aria-hidden="true"></div>
    <router-outlet />
    <!-- "Confirma que eres tú": la piden las acciones críticas (ver ReautenticacionService). Se carga la primera
         vez que hace falta, para no pesar en la carga inicial. -->
    @defer (when reauth.pedido()) {
      <app-reautenticacion />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // Se crean al arrancar: aplican el tema guardado y el título de la pestaña.
  private readonly theme = inject(ThemeService);
  private readonly page = inject(PageService);
  protected readonly reauth = inject(ReautenticacionService);
}
