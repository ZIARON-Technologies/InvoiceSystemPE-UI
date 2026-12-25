import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PERMISOS_PLATAFORMA } from '../../../../core/models/permisos';
import {
  PlataformaApi,
  UsuarioPermisosPlataforma,
} from '../../../../core/services/api/plataforma.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { fechaCorta, hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Permisos de plataforma que se pueden asignar, con lo que permiten hacer. */
const PERMISOS: readonly { codigo: string; nombre: string; detalle: string }[] = [
  {
    codigo: PERMISOS_PLATAFORMA.pagosConsultar,
    nombre: 'Consultar cuentas y pagos',
    detalle: 'Ve cuentas, períodos, pagos, vouchers y planes a medida.',
  },
  {
    codigo: PERMISOS_PLATAFORMA.pagosResolver,
    nombre: 'Resolver pagos',
    detalle: 'Concilia intentos, aprueba vouchers, revisa incidencias y rehabilita períodos.',
  },
  {
    codigo: PERMISOS_PLATAFORMA.pagosConfigurar,
    nombre: 'Configurar la oferta',
    detalle: 'Edita planes, cupones, bancos y propuestas a medida.',
  },
  {
    codigo: PERMISOS_PLATAFORMA.auditoriaConsultar,
    nombre: 'Consultar auditoría',
    detalle: 'Ve la auditoría y los eventos técnicos de la plataforma.',
  },
  {
    codigo: PERMISOS_PLATAFORMA.permisosAdministrar,
    nombre: 'Administrar permisos',
    detalle: 'Asigna y retira estos permisos a otras personas.',
  },
];

/** Cambio que se está por confirmar. */
interface Cambio {
  persona: UsuarioPermisosPlataforma;
  codigo: string;
  nombre: string;
  activo: boolean;
}

/**
 * Permisos de plataforma (personal interno): quién los tiene, búsqueda por correo y asignación o retiro con motivo y
 * vencimiento opcional. Nadie puede cambiar sus propios permisos y solo se asignan a personas con verificación en dos
 * pasos; la API lo vuelve a comprobar y registra cada cambio.
 */
@Component({
  selector: 'app-permisos-plataforma',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    FormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  template: `
    <div class="flex flex-col gap-4">
      <section class="ui-card" aria-labelledby="pp-buscar-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="search" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="pp-buscar-titulo">Buscar una persona</h2>
            <div class="ui-card-subtitle">
              Escribe el correo exacto con el que inicia sesión. Debe tener activa la verificación
              en dos pasos para recibir permisos.
            </div>
          </div>
        </div>
        <form class="flex flex-wrap items-end gap-3 p-[1.15rem]" (ngSubmit)="buscar()">
          <div class="ui-field min-w-64 flex-1">
            <label class="ui-label" for="pp-correo">Correo</label>
            <input
              id="pp-correo"
              class="ui-input"
              type="email"
              autocomplete="off"
              maxlength="254"
              name="correo"
              [(ngModel)]="correo"
            />
          </div>
          <button
            class="ui-btn ui-btn-primary max-sm:w-full"
            type="submit"
            [disabled]="ocupado() || !correo.trim()"
          >
            <app-icon name="search" [size]="16" />Buscar
          </button>
        </form>
        @if (errorBusqueda(); as e) {
          <div class="px-[1.15rem] pb-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        }
        @if (encontrado(); as u) {
          <div class="border-t border-line p-[1.15rem]">
            <ng-container
              [ngTemplateOutlet]="persona"
              [ngTemplateOutletContext]="{ $implicit: u }"
            />
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="pp-asignados-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="key-round" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="pp-asignados-titulo">Personas con permisos</h2>
            <div class="ui-card-subtitle">Solo se muestran los permisos vigentes.</div>
          </div>
        </div>
        @if (error(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (asignados() === null) {
          <div class="ui-empty">Cargando…</div>
        } @else if (asignados()!.length === 0) {
          <div class="ui-empty">Nadie tiene permisos de plataforma vigentes.</div>
        } @else {
          @for (u of asignados()!; track u.usuarioId) {
            <div class="border-b border-line p-[1.15rem] last:border-b-0">
              <ng-container
                [ngTemplateOutlet]="persona"
                [ngTemplateOutletContext]="{ $implicit: u }"
              />
            </div>
          }
        }
      </section>
    </div>

    <ng-template #persona let-u>
      <div class="flex flex-wrap items-start gap-3">
        <div class="min-w-0 flex-1">
          <strong class="block">{{ u.nombre }}</strong>
          <span class="text-sm text-muted">{{ u.correo }}</span>
        </div>
        @if (!u.activo) {
          <span class="ui-status is-err">Inactivo</span>
        } @else if (!u.mfaHabilitado) {
          <span class="ui-status is-warn">Sin verificación en dos pasos</span>
        }
        @if (esYo(u)) {
          <span class="ui-status is-info">Eres tú</span>
        }
      </div>
      <ul class="m-0 mt-3 grid list-none gap-2 p-0 md:grid-cols-2">
        @for (p of catalogo; track p.codigo) {
          @let asignado = permiso(u, p.codigo);
          <li class="flex items-start gap-3 rounded-lg border border-line p-3">
            <app-icon
              [name]="asignado ? 'circle-check' : 'circle'"
              [size]="18"
              [class.text-ok]="!!asignado"
              [class.text-dim]="!asignado"
            />
            <div class="min-w-0 flex-1 text-sm">
              <div class="font-medium">{{ p.nombre }}</div>
              <div class="text-xs text-muted">{{ p.detalle }}</div>
              @if (asignado?.expiraEl; as vence) {
                <div class="text-xs text-warn">Vence el {{ vence | date: 'dd/MM/yyyy' }}</div>
              }
            </div>
            @if (!esYo(u)) {
              @if (asignado) {
                <button
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  type="button"
                  [disabled]="ocupado()"
                  (click)="abrir(u, p.codigo, p.nombre, false)"
                >
                  Retirar
                </button>
              } @else if (u.activo && u.mfaHabilitado) {
                <button
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  type="button"
                  [disabled]="ocupado()"
                  (click)="abrir(u, p.codigo, p.nombre, true)"
                >
                  Asignar
                </button>
              }
            }
          </li>
        }
      </ul>
    </ng-template>

    <app-modal
      [(abierto)]="modal"
      [titulo]="cambio()?.activo ? 'Asignar permiso' : 'Retirar permiso'"
      [subtitulo]="cambio() ? cambio()!.nombre + ' · ' + cambio()!.persona.nombre : ''"
    >
      <div class="flex flex-col gap-3">
        <div class="ui-field">
          <label class="ui-label" for="pp-motivo">Motivo</label>
          <textarea
            id="pp-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="motivo"
          ></textarea>
        </div>
        @if (cambio()?.activo) {
          <div class="ui-field">
            <label class="ui-label" for="pp-vence">Vence (opcional)</label>
            <app-date-picker inputId="pp-vence" [minDate]="manana" [(ngModel)]="vence" />
            <p class="m-0 text-xs text-muted">Sin fecha, el permiso queda hasta que se retire.</p>
          </div>
        }
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn"
          [class.ui-btn-primary]="cambio()?.activo"
          [class.ui-btn-danger]="!cambio()?.activo"
          type="button"
          [disabled]="ocupado() || !motivo.trim()"
          (click)="guardar()"
        >
          {{ cambio()?.activo ? 'Asignar' : 'Retirar' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PermisosPlataformaComponent {
  private readonly api = inject(PlataformaApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly catalogo = PERMISOS;
  protected readonly manana = sumarDias(hoyPeru(), 1);
  protected readonly asignados = signal<UsuarioPermisosPlataforma[] | null>(null);
  protected readonly encontrado = signal<UsuarioPermisosPlataforma | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly errorBusqueda = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly modal = signal(false);
  protected readonly cambio = signal<Cambio | null>(null);
  private readonly yo = computed(() => this.auth.usuario()?.idPublico ?? null);
  protected correo = '';
  protected motivo = '';
  protected vence: string | null = null;

  constructor() {
    this.cargar();
  }

  protected esYo(u: UsuarioPermisosPlataforma): boolean {
    return u.usuarioId === this.yo();
  }

  protected permiso(u: UsuarioPermisosPlataforma, codigo: string) {
    return u.permisos.find((p) => p.codigo === codigo) ?? null;
  }

  protected buscar(): void {
    const correo = this.correo.trim();
    if (!correo) return;
    this.ocupado.set(true);
    this.errorBusqueda.set(null);
    this.encontrado.set(null);
    this.api.buscarUsuarioPlataforma(correo).subscribe({
      next: (u) => {
        this.ocupado.set(false);
        this.encontrado.set(u);
      },
      error: (e) => {
        this.ocupado.set(false);
        this.errorBusqueda.set(mensajeDeError(e, 'No pudimos buscar a la persona.'));
      },
    });
  }

  protected abrir(
    persona: UsuarioPermisosPlataforma,
    codigo: string,
    nombre: string,
    activo: boolean,
  ): void {
    this.cambio.set({ persona, codigo, nombre, activo });
    this.motivo = '';
    this.vence = null;
    this.errorModal.set(null);
    this.modal.set(true);
  }

  protected async guardar(): Promise<void> {
    const c = this.cambio();
    const motivo = this.motivo.trim();
    if (!c || !motivo) return;
    const ok = await this.confirm.preguntar({
      titulo: c.activo ? '¿Asignar el permiso?' : '¿Retirar el permiso?',
      mensaje: `${c.nombre} ${c.activo ? 'para' : 'de'} ${c.persona.nombre}${c.activo && this.vence ? `, hasta el ${fechaCorta(this.vence)}` : ''}. Queda registrado con tu motivo.`,
      aceptar: c.activo ? 'Sí, asignar' : 'Sí, retirar',
      peligro: !c.activo,
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.errorModal.set(null);
    this.api
      .cambiarPermisoPlataforma(c.persona.usuarioId, {
        codigo: c.codigo,
        activo: c.activo,
        // Fin del día elegido en hora de Perú.
        expiraEl: c.activo && this.vence ? `${sumarDias(this.vence, 1)}T04:59:59Z` : null,
        motivo,
      })
      .subscribe({
        next: () => {
          this.ocupado.set(false);
          this.modal.set(false);
          this.toast.mostrar(c.activo ? 'Permiso asignado.' : 'Permiso retirado.', 'ok');
          this.cargar();
          if (this.encontrado()?.usuarioId === c.persona.usuarioId) {
            this.correo = c.persona.correo;
            this.buscar();
          }
        },
        error: (e) => {
          this.ocupado.set(false);
          this.errorModal.set(mensajeDeError(e, 'No se pudo guardar el cambio.'));
        },
      });
  }

  private cargar(): void {
    this.error.set(null);
    this.api.asignacionesPlataforma().subscribe({
      next: (lista) => this.asignados.set(lista),
      error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar los permisos.')),
    });
  }
}
