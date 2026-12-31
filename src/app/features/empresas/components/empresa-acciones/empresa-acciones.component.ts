import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { AuthService, RUTA_ELEGIR_EMPRESA } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Zona de cierre en "Datos de la empresa": salir de la empresa (quitarse el acceso) o desactivarla para todos.
 * Ninguna borra información: comprobantes, guías y auditoría se conservan. Ambas son acciones críticas: la API
 * pide confirmar la contraseña (lo resuelve `authInterceptor`). Al terminar, la sesión ya no puede seguir en esta
 * empresa: se pasa a elegir otra o, si no quedan, se cierra la sesión.
 */
@Component({
  selector: 'app-empresa-acciones',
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
            [disabled]="procesando()"
            (click)="salir()"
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
            [disabled]="procesando()"
            (click)="desactivar()"
          >
            <app-icon name="power" [size]="16" />Desactivar
          </button>
        </li>
      </ul>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpresaAccionesComponent {
  private readonly api = inject(EmpresasApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly procesando = signal(false);

  protected async salir(): Promise<void> {
    const empresa = this.auth.empresa()?.razonSocial ?? 'esta empresa';
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Salir de la empresa?',
        mensaje: `Dejarás de tener acceso a ${empresa}. Para volver, un administrador tendrá que darte acceso otra vez.`,
        aceptar: 'Sí, salir',
        peligro: true,
      }))
    ) {
      return;
    }
    this.ejecutar(this.api.salirDeActual(), `Saliste de ${empresa}.`);
  }

  protected async desactivar(): Promise<void> {
    const empresa = this.auth.empresa()?.razonSocial ?? 'esta empresa';
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Desactivar la empresa?',
        mensaje: `${empresa} quedará desactivada para todas las personas: nadie podrá emitir ni entrar a ella. La información se conserva.`,
        aceptar: 'Sí, desactivar',
        peligro: true,
      }))
    ) {
      return;
    }
    this.ejecutar(this.api.desactivarActual(), `Desactivaste ${empresa}.`);
  }

  private ejecutar(accion: ReturnType<EmpresasApi['salirDeActual']>, mensaje: string): void {
    if (this.procesando()) {
      return;
    }
    this.procesando.set(true);
    accion.subscribe({
      next: () => {
        this.procesando.set(false);
        this.toast.mostrar(mensaje, 'ok');
        if (this.auth.totalEmpresas() > 1) {
          void this.router.navigateByUrl(RUTA_ELEGIR_EMPRESA);
        } else {
          this.auth.cerrarSesion();
        }
      },
      error: (error: unknown) => {
        this.procesando.set(false);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }
}
