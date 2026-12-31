import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { AuthService, AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import {
  StartStepsComponent,
  startSteps,
} from '../../../../shared/components/start-steps/start-steps.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
import { LanguageSelectComponent } from '../../../../shared/components/language-select/language-select.component';
/**
 * Marco de las pantallas sin sesión (inicio de sesión, recuperar contraseña): panel de marca a la
 * izquierda (solo desde 1024 px) y el formulario a la derecha. Estilos: styles.css, sección 6.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [TxPipe, RouterOutlet, BrandComponent, IconComponent, StartStepsComponent, LanguageSelectComponent],
  template: `
    <div class="auth-page">
      <aside class="auth-aside">
        <div appBrand></div>

        @if (isRecord()) {
          <div>
            <p class="auth-aside-kicker">{{ 'common.getStartedMinutes' | tx }}</p>
            <h2 class="auth-aside-title">
              {{ 'auth.fourSteps' | tx }}<br />
              <em>{{ 'auth.startInvoicing' | tx }}</em>
            </h2>
            <app-start-steps [steps]="recordSteps" />
            <p class="auth-aside-note">
              <app-icon name="monitor" [size]="16" />{{ 'auth.worksBrowserComputerTabletPhone' | tx }}
            </p>
          </div>
        } @else {
          <div>
            <p class="auth-aside-kicker">{{ 'auth.sunatElectronicInvoicing' | tx }}</p>
            <h2 class="auth-aside-title">
              {{ 'auth.invoicesReceiptsSeconds' | tx }}<br />
              <em>{{ 'auth.alwaysCompliantSunat' | tx }}</em>
            </h2>
            <ul class="auth-aside-list">
              @for (point of points; track point) {
                <li><app-icon name="circle-check" [size]="19" />{{ point }}</li>
              }
            </ul>
          </div>
        }

        <p class="auth-aside-foot m-0">{{ 'common.product' | tx }} <strong>ZIARON Technologies</strong></p>
      </aside>

      <main class="auth-main">
        <div class="auth-top">
          <div appBrand></div>
          <span class="flex-1"></span>
          <app-language-select />
          <button
            type="button"
            class="app-header-btn"
            [attr.aria-label]="theme.isDark() ? ('common.switchLightMode' | tx) : ('common.switchDarkMode' | tx)"
            (click)="theme.change(theme.isDark() ? 'light' : 'dark')"
          >
            <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" [size]="19" />
          </button>
        </div>

        <div class="auth-body">
          <router-outlet />
        </div>

        <div class="auth-foot">
          <span>{{ 'common.invoicesystemV' | tx: { year: (year), version: (version) } }}</span>
        </div>
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {
  protected readonly theme = inject(ThemeService);

  protected readonly year = new Date().getFullYear();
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
  protected readonly isRecord = computed(
    () =>
      this.url().startsWith(AUTH_PATHS.record) ||
      (this.url().startsWith(AUTH_PATHS.confirmEmail) && this.auth.recordConfirming()),
  );

  protected readonly points = [
    tx('auth.invoicesReceiptsNotesDespatchAdvices'),
    tx('extra.sunatStatusEveryDocumentGlance'),
    tx('auth.severalCompaniesUsersOneAccount'),
    tx('auth.accountProtectedTwoStepVerification'),
  ];

  /** Al crear la cuenta se está en el primer paso; los demás siguen en el asistente de inicio. */
  protected readonly recordSteps = startSteps(0);
}
