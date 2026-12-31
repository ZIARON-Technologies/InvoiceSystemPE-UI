import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { AuthService, PATH_CHOOSE_COMPANY } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Zona de cierre en "Datos de la empresa": salir de la empresa (quitarse el acceso) o desactivarla para todos.
 * Ninguna borra información: comprobantes, guías y auditoría se conservan. Ambas son acciones críticas: la API
 * pide confirmar la contraseña (lo resuelve `authInterceptor`). Al terminar, la sesión ya no puede seguir en esta
 * empresa: se pasa a elegir otra o, si no quedan, se cierra la sesión.
 */
@Component({
  selector: 'app-company-actions',
  imports: [IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="empresa-acciones-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon text-err"><app-icon name="power" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="empresa-acciones-titulo">Dejar de usar esta empresa</h2>
          <div class="ui-card-subtitle">
            Nada se borra: los comprobantes, las guías y el historial se conservan.
          </div>
        </div>
      </div>
      <ul class="m-0 flex list-none flex-col p-0">
        <li class="flex flex-wrap items-center gap-3 border-b border-line px-[1.15rem] py-3">
          <div class="min-w-0 flex-1">
            <strong class="block">Salir de la empresa</strong>
            <span class="text-sm text-muted"
              >Dejas de tener acceso. Las demás personas siguen trabajando con normalidad.</span
            >
          </div>
          <button
            type="button"
            class="ui-btn ui-btn-ghost ui-btn-sm max-sm:w-full"
            [disabled]="processing()"
            (click)="exit()"
          >
            <app-icon name="log-out" [size]="16" />Salir
          </button>
        </li>
        <li class="flex flex-wrap items-center gap-3 px-[1.15rem] py-3">
          <div class="min-w-0 flex-1">
            <strong class="block">Desactivar la empresa</strong>
            <span class="text-sm text-muted"
              >Nadie podrá emitir ni entrar a ella. Solo la persona dueña de la cuenta puede
              hacerlo.</span
            >
          </div>
          <button
            type="button"
            class="ui-btn ui-btn-danger ui-btn-sm max-sm:w-full"
            [disabled]="processing()"
            (click)="deactivate()"
          >
            <app-icon name="power" [size]="16" />Desactivar
          </button>
        </li>
      </ul>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyActionsComponent {
  private readonly api = inject(CompaniesApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly processing = signal(false);

  protected async exit(): Promise<void> {
    const company = this.auth.company()?.legalName ?? 'esta empresa';
    if (
      !(await this.confirm.ask({
        title: '¿Salir de la empresa?',
        message: `Dejarás de tener acceso a ${company}. Para volver, un administrador tendrá que darte acceso otra vez.`,
        accept: 'Sí, salir',
        danger: true,
      }))
    ) {
      return;
    }
    this.run(this.api.exitCurrent(), `Saliste de ${company}.`);
  }

  protected async deactivate(): Promise<void> {
    const company = this.auth.company()?.legalName ?? 'esta empresa';
    if (
      !(await this.confirm.ask({
        title: '¿Desactivar la empresa?',
        message: `${company} quedará desactivada para todas las personas: nadie podrá emitir ni entrar a ella. La información se conserva.`,
        accept: 'Sí, desactivar',
        danger: true,
      }))
    ) {
      return;
    }
    this.run(this.api.deactivateCurrent(), `Desactivaste ${company}.`);
  }

  private run(action: ReturnType<CompaniesApi['exitCurrent']>, message: string): void {
    if (this.processing()) {
      return;
    }
    this.processing.set(true);
    action.subscribe({
      next: () => {
        this.processing.set(false);
        this.toast.show(message, 'ok');
        if (this.auth.companiesTotal() > 1) {
          void this.router.navigateByUrl(PATH_CHOOSE_COMPANY);
        } else {
          this.auth.signOut();
        }
      },
      error: (error: unknown) => {
        this.processing.set(false);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }
}
