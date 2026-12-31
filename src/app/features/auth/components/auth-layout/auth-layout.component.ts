import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { AuthService, RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import {
  PasosInicioComponent,
  pasosInicio,
} from '../../../../shared/components/pasos-inicio/pasos-inicio.component';

/**
 * Marco de las pantallas sin sesión (inicio de sesión, recuperar contraseña): panel de marca a la
 * izquierda (solo desde 1024 px) y el formulario a la derecha. Estilos: styles.css, sección 6.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, BrandComponent, IconComponent, PasosInicioComponent],
  template: `
    <div class="auth-page">
      <aside class="auth-aside">
        <div appBrand></div>

        @if (esRegistro()) {
          <div>
            <p class="auth-aside-kicker">Empieza en minutos</p>
            <h2 class="auth-aside-title">
              Cuatro pasos y<br />
              <em>empiezas a facturar.</em>
            </h2>
            <app-pasos-inicio [pasos]="pasosRegistro" />
            <p class="auth-aside-nota">
              <app-icon name="monitor" [size]="16" />Funciona en el navegador de tu computadora,
              tablet o celular. No hay nada que instalar.
            </p>
          </div>
        } @else {
          <div>
            <p class="auth-aside-kicker">Facturación electrónica SUNAT</p>
            <h2 class="auth-aside-title">
              Factura y boleta en segundos,<br />
              <em>siempre en regla con SUNAT.</em>
            </h2>
            <ul class="auth-aside-list">
              @for (punto of puntos; track punto) {
                <li><app-icon name="circle-check" [size]="19" />{{ punto }}</li>
              }
            </ul>
          </div>
        }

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

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly auth = inject(AuthService);
  /**
   * Crear cuenta (y confirmar el correo de la cuenta recién creada) muestra los pasos para empezar; las demás
   * pantallas, lo que ofrece el sistema.
   */
  protected readonly esRegistro = computed(
    () =>
      this.url().startsWith(RUTAS_AUTH.registro) ||
      (this.url().startsWith(RUTAS_AUTH.confirmarCorreo) && this.auth.confirmandoRegistro()),
  );

  protected readonly puntos = [
    'Facturas, boletas, notas y guías de remisión, con PDF A4 o ticket de 80 mm listo para imprimir.',
    'El estado en SUNAT de cada comprobante a la vista; reintentos y resúmenes diarios van solos.',
    'Varias empresas y usuarios en una sola cuenta, cada uno con sus permisos.',
    'Tu cuenta protegida con verificación en dos pasos.',
  ];

  /** Al crear la cuenta se está en el primer paso; los demás siguen en el asistente de inicio. */
  protected readonly pasosRegistro = pasosInicio(0);
}
