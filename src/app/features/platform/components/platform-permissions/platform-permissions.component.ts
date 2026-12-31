import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PLATFORM_PERMISSIONS } from '../../../../core/models/permissions';
import {
  PlatformApi,
  PlatformPermissionUser,
} from '../../../../core/services/api/platform.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { shortDate, peruToday, addDays } from '../../../../core/utils/dates';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Permisos de plataforma que se pueden asignar, con lo que permiten hacer. */
const PERMISSIONS: readonly { code: string; name: string; detail: string }[] = [
  {
    code: PLATFORM_PERMISSIONS.paymentsQuery,
    name: 'Consultar cuentas y pagos',
    detail: 'Ve cuentas, períodos, pagos, vouchers y planes a medida.',
  },
  {
    code: PLATFORM_PERMISSIONS.paymentsResolver,
    name: 'Resolver pagos',
    detail: 'Concilia intentos, aprueba vouchers, revisa incidencias y rehabilita períodos.',
  },
  {
    code: PLATFORM_PERMISSIONS.paymentsConfigure,
    name: 'Configurar la oferta',
    detail: 'Edita planes, cupones, bancos y propuestas a medida.',
  },
  {
    code: PLATFORM_PERMISSIONS.auditQuery,
    name: 'Consultar auditoría',
    detail: 'Ve la auditoría y los eventos técnicos de la plataforma.',
  },
  {
    code: PLATFORM_PERMISSIONS.permissionsManage,
    name: 'Administrar permisos',
    detail: 'Asigna y retira estos permisos a otras personas.',
  },
];

/** Cambio que se está por confirmar. */
interface Change {
  person: PlatformPermissionUser;
  code: string;
  name: string;
  active: boolean;
}

/**
 * Permisos de plataforma (personal interno): quién los tiene, búsqueda por correo y asignación o retiro con motivo y
 * vencimiento opcional. Nadie puede cambiar sus propios permisos y solo se asignan a personas con verificación en dos
 * pasos; la API lo vuelve a comprobar y registra cada cambio.
 */
@Component({
  selector: 'app-platform-permissions',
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
        <form class="flex flex-wrap items-end gap-3 p-[1.15rem]" (ngSubmit)="search()">
          <div class="ui-field min-w-64 flex-1">
            <label class="ui-label" for="pp-correo">Correo</label>
            <input
              id="pp-correo"
              class="ui-input"
              type="email"
              autocomplete="off"
              maxlength="254"
              name="correo"
              [(ngModel)]="email"
            />
          </div>
          <button
            class="ui-btn ui-btn-primary max-sm:w-full"
            type="submit"
            [disabled]="busy() || !email.trim()"
          >
            <app-icon name="search" [size]="16" />Buscar
          </button>
        </form>
        @if (searchError(); as e) {
          <div class="px-[1.15rem] pb-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        }
        @if (found(); as u) {
          <div class="border-t border-line p-[1.15rem]">
            <ng-container
              [ngTemplateOutlet]="person"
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
        } @else if (assigned() === null) {
          <div class="ui-empty">Cargando…</div>
        } @else if (assigned()!.length === 0) {
          <div class="ui-empty">Nadie tiene permisos de plataforma vigentes.</div>
        } @else {
          @for (u of assigned()!; track u.userId) {
            <div class="border-b border-line p-[1.15rem] last:border-b-0">
              <ng-container
                [ngTemplateOutlet]="person"
                [ngTemplateOutletContext]="{ $implicit: u }"
              />
            </div>
          }
        }
      </section>
    </div>

    <ng-template #person let-u>
      <div class="flex flex-wrap items-start gap-3">
        <div class="min-w-0 flex-1">
          <strong class="block">{{ u.name }}</strong>
          <span class="text-sm text-muted">{{ u.email }}</span>
        </div>
        @if (!u.active) {
          <span class="ui-status is-err">Inactivo</span>
        } @else if (!u.mfaEnabled) {
          <span class="ui-status is-warn">Sin verificación en dos pasos</span>
        }
        @if (isYo(u)) {
          <span class="ui-status is-info">Eres tú</span>
        }
      </div>
      <ul class="m-0 mt-3 grid list-none gap-2 p-0 md:grid-cols-2">
        @for (p of catalog; track p.code) {
          @let asignado = permission(u, p.code);
          <li class="flex items-start gap-3 rounded-lg border border-line p-3">
            <app-icon
              [name]="asignado ? 'circle-check' : 'circle'"
              [size]="18"
              [class.text-ok]="!!asignado"
              [class.text-dim]="!asignado"
            />
            <div class="min-w-0 flex-1 text-sm">
              <div class="font-medium">{{ p.name }}</div>
              <div class="text-xs text-muted">{{ p.detail }}</div>
              @if (asignado?.expiresAt; as expires) {
                <div class="text-xs text-warn">Vence el {{ expires | date: 'dd/MM/yyyy' }}</div>
              }
            </div>
            @if (!isYo(u)) {
              @if (asignado) {
                <button
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  type="button"
                  [disabled]="busy()"
                  (click)="open(u, p.code, p.name, false)"
                >
                  Retirar
                </button>
              } @else if (u.active && u.mfaEnabled) {
                <button
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  type="button"
                  [disabled]="busy()"
                  (click)="open(u, p.code, p.name, true)"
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
      [(isOpen)]="modal"
      [title]="change()?.active ? 'Asignar permiso' : 'Retirar permiso'"
      [subtitle]="change() ? change()!.name + ' · ' + change()!.person.name : ''"
    >
      <div class="flex flex-col gap-3">
        <div class="ui-field">
          <label class="ui-label" for="pp-motivo">Motivo</label>
          <textarea
            id="pp-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
          ></textarea>
        </div>
        @if (change()?.active) {
          <div class="ui-field">
            <label class="ui-label" for="pp-vence">Vence (opcional)</label>
            <app-date-picker inputId="pp-vence" [minDate]="tomorrow" [(ngModel)]="expires" />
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
          [class.ui-btn-primary]="change()?.active"
          [class.ui-btn-danger]="!change()?.active"
          type="button"
          [disabled]="busy() || !reason.trim()"
          (click)="save()"
        >
          {{ change()?.active ? 'Asignar' : 'Retirar' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformPermissionsComponent {
  private readonly api = inject(PlatformApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly catalog = PERMISSIONS;
  protected readonly tomorrow = addDays(peruToday(), 1);
  protected readonly assigned = signal<PlatformPermissionUser[] | null>(null);
  protected readonly found = signal<PlatformPermissionUser | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly searchError = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly modal = signal(false);
  protected readonly change = signal<Change | null>(null);
  private readonly yo = computed(() => this.auth.user()?.publicId ?? null);
  protected email = '';
  protected reason = '';
  protected expires: string | null = null;

  constructor() {
    this.load();
  }

  protected isYo(u: PlatformPermissionUser): boolean {
    return u.userId === this.yo();
  }

  protected permission(u: PlatformPermissionUser, code: string) {
    return u.permissions.find((p) => p.code === code) ?? null;
  }

  protected search(): void {
    const email = this.email.trim();
    if (!email) return;
    this.busy.set(true);
    this.searchError.set(null);
    this.found.set(null);
    this.api.searchPlatformUser(email).subscribe({
      next: (u) => {
        this.busy.set(false);
        this.found.set(u);
      },
      error: (e) => {
        this.busy.set(false);
        this.searchError.set(errorMessage(e, 'No pudimos buscar a la persona.'));
      },
    });
  }

  protected open(
    person: PlatformPermissionUser,
    code: string,
    name: string,
    active: boolean,
  ): void {
    this.change.set({ person, code, name, active });
    this.reason = '';
    this.expires = null;
    this.errorModal.set(null);
    this.modal.set(true);
  }

  protected async save(): Promise<void> {
    const c = this.change();
    const reason = this.reason.trim();
    if (!c || !reason) return;
    const ok = await this.confirm.ask({
      title: c.active ? '¿Asignar el permiso?' : '¿Retirar el permiso?',
      message: `${c.name} ${c.active ? 'para' : 'de'} ${c.person.name}${c.active && this.expires ? `, hasta el ${shortDate(this.expires)}` : ''}. Queda registrado con tu motivo.`,
      accept: c.active ? 'Sí, asignar' : 'Sí, retirar',
      danger: !c.active,
    });
    if (!ok) return;
    this.busy.set(true);
    this.errorModal.set(null);
    this.api
      .changePlatformPermission(c.person.userId, {
        code: c.code,
        active: c.active,
        // Fin del día elegido en hora de Perú.
        expiresAt: c.active && this.expires ? `${addDays(this.expires, 1)}T04:59:59Z` : null,
        reason,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modal.set(false);
          this.toast.show(c.active ? 'Permiso asignado.' : 'Permiso retirado.', 'ok');
          this.load();
          if (this.found()?.userId === c.person.userId) {
            this.email = c.person.email;
            this.search();
          }
        },
        error: (e) => {
          this.busy.set(false);
          this.errorModal.set(errorMessage(e, 'No se pudo guardar el cambio.'));
        },
      });
  }

  private load(): void {
    this.error.set(null);
    this.api.platformAssignments().subscribe({
      next: (list) => this.assigned.set(list),
      error: (e) => this.error.set(errorMessage(e, 'No pudimos cargar los permisos.')),
    });
  }
}
