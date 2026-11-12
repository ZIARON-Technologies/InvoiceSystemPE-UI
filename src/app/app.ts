import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { PageService } from './core/services/ui/page.service';
import { ThemeService } from './core/services/ui/theme.service';
import { ConfirmComponent } from './shared/components/confirm/confirm.component';
import { ToastsComponent } from './shared/components/toasts/toasts.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastsComponent, ConfirmComponent],
  // La línea superior con el degradado de la marca va en toda la app (también sin sesión).
  template: `
    <div class="app-topline" aria-hidden="true"></div>
    <router-outlet />
    <app-toasts />
    <app-confirm />
  `,
})
export class App {
  // Se crean al arrancar: aplican el tema guardado y el título de la pestaña.
  private readonly theme = inject(ThemeService);
  private readonly page = inject(PageService);
}
