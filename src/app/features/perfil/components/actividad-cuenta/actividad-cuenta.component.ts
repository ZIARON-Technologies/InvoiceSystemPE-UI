import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { EventoSeguridad } from '../../../../core/models/seguridad-cuenta.model';
import { SeguridadCuentaApi } from '../../../../core/services/api/seguridad-cuenta.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * "Actividad reciente" de la cuenta (Mi perfil): inicios de sesión, intentos fallidos, bloqueos y cambios de
 * seguridad. Lo que conviene revisar (intento fallido, equipo nuevo, bloqueo) va marcado, con la indicación de
 * cambiar la contraseña si no fue la persona.
 */
@Component({
  selector: 'app-actividad-cuenta',
  imports: [DatePipe, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="actividad-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="actividad-titulo">Actividad reciente</h2>
          <div class="ui-card-subtitle">
            Si ves algo que no hiciste, cambia tu contraseña y activa la verificación en dos pasos.
          </div>
        </div>
      </div>
      @if (cargando()) {
        <div class="ui-empty">
          <app-icon name="loader-circle" [size]="20" class="ui-spin" />Cargando la actividad…
        </div>
      } @else if (error(); as mensaje) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="cargar()">
              Reintentar
            </button>
          </div>
        </div>
      } @else if (eventos().length === 0) {
        <div class="ui-empty">Todavía no hay actividad registrada.</div>
      } @else {
        <ul class="m-0 flex list-none flex-col p-0">
          @for (evento of eventos(); track $index) {
            <li
              class="flex items-start gap-3 border-b border-line px-[1.15rem] py-3 last:border-b-0"
            >
              <span
                class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full"
                [class]="evento.alerta ? 'bg-warn-bg text-warn' : 'bg-surface-2 text-muted'"
                ><app-icon [name]="evento.alerta ? 'shield-alert' : 'circle-check'" [size]="16"
              /></span>
              <div class="min-w-0 flex-1">
                <span class="block">{{ evento.descripcion }}</span>
                <span class="text-xs text-dim">
                  {{ evento.fecha | date: 'dd/MM/yyyy HH:mm' }}
                  @if (evento.ip) {
                    · IP {{ evento.ip }}
                  }
                </span>
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActividadCuentaComponent {
  private readonly api = inject(SeguridadCuentaApi);

  protected readonly eventos = signal<EventoSeguridad[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.api.actividad().subscribe({
      next: (eventos) => {
        this.eventos.set(eventos);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos cargar la actividad de tu cuenta.'));
        this.cargando.set(false);
      },
    });
  }
}
