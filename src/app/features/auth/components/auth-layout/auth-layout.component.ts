import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { environment } from '../../../../../environments/environment';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Marco de las pantallas sin sesión (inicio de sesión, recuperar contraseña): panel de marca a la
 * izquierda (solo desde 1024 px) y el formulario a la derecha. Estilos: styles.css, sección 6.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, BrandComponent, IconComponent],
  template: `
    <div class="auth-page">
      <aside class="auth-aside">
        <div appBrand></div>

        <div>
          <h2 class="auth-aside-title">
            Factura, boleta y notas.<br />
            <em>En regla con SUNAT, sin complicarte.</em>
          </h2>
          <ul class="auth-aside-list">
            @for (punto of puntos; track punto) {
              <li><app-icon name="circle-check" [size]="19" />{{ punto }}</li>
            }
          </ul>
        </div>

        <p class="auth-aside-foot m-0">Un producto de <strong>ZIARON Technologies</strong></p>
      </aside>

      <main class="auth-main">
        <div class="auth-top">
          <div appBrand></div>
          <button
            type="button"
            class="app-header-btn"
            [attr.aria-label]="theme.esOscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            (click)="theme.cambiar(theme.esOscuro() ? 'claro' : 'oscuro')"
          >
            <app-icon [name]="theme.esOscuro() ? 'sun' : 'moon'" [size]="19" />
          </button>
        </div>

        <div class="auth-body">
          <router-outlet />
        </div>

        <div class="auth-foot">
          <span>© {{ anio }} InvoiceSystem · v{{ version }}</span>
          <span class="ui-env" [class.is-produccion]="esProduccion">
            {{ esProduccion ? 'PRODUCCIÓN' : 'BETA · PRUEBAS SUNAT' }}
          </span>
        </div>
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {
  protected readonly theme = inject(ThemeService);

  protected readonly anio = new Date().getFullYear();
  protected readonly version = environment.appVersion;
  protected readonly esProduccion = environment.ambienteSunat === 'PRODUCCION';

  protected readonly puntos = [
    'Emite en segundos desde la computadora, la tablet o el celular.',
    'Varias empresas en una sola cuenta: cambia de RUC con un buscador.',
    'Sigue el estado de cada comprobante en SUNAT, sin adivinar.',
  ];
}
