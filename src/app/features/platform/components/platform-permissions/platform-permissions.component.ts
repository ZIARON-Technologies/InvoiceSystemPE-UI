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

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Permisos de plataforma que se pueden asignar, con lo que permiten hacer. */
const PERMISSIONS: readonly { code: string; name: string; detail: string }[] = [
  {
    code: PLATFORM_PERMISSIONS.paymentsQuery,
    get name() { return tx('platform.viewAccountsPayments'); },
    get detail() { return tx('platform.viewAccountsPeriodsPaymentsVouchers'); },
  },
  {
    code: PLATFORM_PERMISSIONS.paymentsResolver,
    get name() { return tx('platform.resolvePayments'); },
    get detail() { return tx('platform.reconcileAttemptsApproveVouchersReview'); },
  },
  {
    code: PLATFORM_PERMISSIONS.paymentsConfigure,
    get name() { return tx('platform.setUpOffer'); },
    get detail() { return tx('platform.editPlansCouponsBanksCustom'); },
  },
  {
    code: PLATFORM_PERMISSIONS.auditQuery,
    get name() { return tx('platform.viewAudit'); },
    get detail() { return tx('platform.viewPlatformAuditTechnicalEvents'); },
  },
  {
    code: PLATFORM_PERMISSIONS.permissionsManage,
    get name() { return tx('platform.managePermissions'); },
    get detail() { return tx('platform.assignWithdrawThesePermissionsOther'); },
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
  imports: [TxPipe, 
    DatePipe,
    NgTemplateOutlet,
    FormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  template: `
    <div class="flex flex-col gap-4">
      <section class="ui-card" aria-labelledby="pp-search-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="search" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="pp-search-title">{{ 'platform.findPerson' | tx }}</h2>
            <div class="ui-card-subtitle">
              {{ 'platform.enterExactEmailTheySign' | tx }}
            </div>
          </div>
        </div>
        <form class="flex flex-wrap items-end gap-3 p-[1.15rem]" (ngSubmit)="search()">
          <div class="ui-field min-w-64 flex-1">
            <label class="ui-label" for="pp-email">{{ 'common.email' | tx }}</label>
            <input
              id="pp-email"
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
            <app-icon name="search" [size]="16" />{{ 'common.search' | tx }}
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

      <section class="ui-card" aria-labelledby="pp-assigned-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="key-round" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="pp-assigned-title">{{ 'platform.peoplePermissions' | tx }}</h2>
            <div class="ui-card-subtitle">{{ 'platform.onlyCurrentPermissionsAreShown' | tx }}</div>
          </div>
        </div>
        @if (error(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (assigned() === null) {
          <div class="ui-empty">{{ 'common.loading' | tx }}</div>
        } @else if (assigned()!.length === 0) {
          <div class="ui-empty">{{ 'platform.nobodyHasCurrentPlatformPermissions' | tx }}</div>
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
          <span class="ui-status is-err">{{ 'platform.inactive2' | tx }}</span>
        } @else if (!u.mfaEnabled) {
          <span class="ui-status is-warn">{{ 'platform.withoutTwoStepVerification' | tx }}</span>
        }
        @if (isYo(u)) {
          <span class="ui-status is-info">{{ 'platform.itIsYou' | tx }}</span>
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
                <div class="text-xs text-warn">{{ 'platform.expires' | tx: { expires: (expires | date: 'dd/MM/yyyy') } }}</div>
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
                  {{ 'common.withdraw' | tx }}
                </button>
              } @else if (u.active && u.mfaEnabled) {
                <button
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  type="button"
                  [disabled]="busy()"
                  (click)="open(u, p.code, p.name, true)"
                >
                  {{ 'platform.assign' | tx }}
                </button>
              }
            }
          </li>
        }
      </ul>
    </ng-template>

    <app-modal
      [(isOpen)]="modal"
      [title]="change()?.active ? ('platform.assignPermission' | tx) : ('platform.withdrawPermission' | tx)"
      [subtitle]="change() ? change()!.name + ' · ' + change()!.person.name : ''"
    >
      <div class="flex flex-col gap-3">
        <div class="ui-field">
          <label class="ui-label" for="pp-reason">{{ 'common.reason' | tx }}</label>
          <textarea
            id="pp-reason"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
          ></textarea>
        </div>
        @if (change()?.active) {
          <div class="ui-field">
            <label class="ui-label" for="pp-expires">{{ 'platform.expiresOptional' | tx }}</label>
            <app-date-picker inputId="pp-expires" [minDate]="tomorrow" [(ngModel)]="expires" />
            <p class="m-0 text-xs text-muted">{{ 'platform.withoutDatePermissionStaysUntil' | tx }}</p>
          </div>
        }
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn"
          [class.ui-btn-primary]="change()?.active"
          [class.ui-btn-danger]="!change()?.active"
          type="button"
          [disabled]="busy() || !reason.trim()"
          (click)="save()"
        >
          {{ change()?.active ? ('platform.assign' | tx) : 'Retirar' }}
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
        this.searchError.set(errorMessage(e, tx('platform.weCouldNotFindPerson')));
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
    const until = c.active && this.expires ? tx('platform.until', { expires: shortDate(this.expires) }) : '';
    const ok = await this.confirm.ask({
      title: c.active ? tx('platform.assignPermission2') : tx('platform.withdrawPermission2'),
      message: c.active
        ? tx('platform.recordedReason', { name: c.name, name2: c.person.name, until: until })
        : tx('platform.fromRecordedReason', { name: c.name, name2: c.person.name }),
      accept: c.active ? tx('platform.yesAssign') : tx('common.yesWithdraw'),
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
          this.toast.show(c.active ? tx('platform.permissionAssigned') : tx('platform.permissionWithdrawn'), 'ok');
          this.load();
          if (this.found()?.userId === c.person.userId) {
            this.email = c.person.email;
            this.search();
          }
        },
        error: (e) => {
          this.busy.set(false);
          this.errorModal.set(errorMessage(e, tx('platform.changeCouldNotSaved')));
        },
      });
  }

  private load(): void {
    this.error.set(null);
    this.api.platformAssignments().subscribe({
      next: (list) => this.assigned.set(list),
      error: (e) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadPermissions'))),
    });
  }
}
