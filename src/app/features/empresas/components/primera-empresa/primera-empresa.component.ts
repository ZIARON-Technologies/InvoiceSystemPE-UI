import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { FooterComponent } from '../../../../layout/footer/footer.component';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { EmpresaFormComponent } from '../empresa-form/empresa-form.component';

/**
 * Primer paso obligatorio de una cuenta sin empresas. Reutiliza el mismo formulario de empresa,
 * pero lo muestra fuera del panel para no exponer módulos que todavía no se pueden utilizar.
 */
@Component({
  selector: 'app-primera-empresa',
  imports: [BrandComponent, EmpresaFormComponent, FooterComponent, IconComponent],
  templateUrl: './primera-empresa.component.html',
  host: { class: 'app-elegir app-onboarding' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimeraEmpresaComponent {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  /** Solo al agregar una empresa adicional; la primera empresa es el paso obligatorio de bienvenida. */
  readonly puedeCancelar = input(false);

  protected cerrarSesion(): void {
    this.auth.cerrarSesion();
  }
}
