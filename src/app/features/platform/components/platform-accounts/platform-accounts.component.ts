import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { PLATFORM_PERMISSIONS } from '../../../../core/models/permissions';
import { Page } from '../../../../core/services/api/checkout.api';
import {
  PlatformAccount,
  PlatformAccountStatus,
  AccountPayment,
  AccountPeriod,
  PlatformApi,
  PlatformSummary,
} from '../../../../core/services/api/platform.api';
import { PlatformAccessService } from '../../../../core/services/platform/platform-access.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { PlatformTrendsComponent } from '../platform-trends/platform-trends.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
const SIZE = 20;

/** Texto y color de cada estado de cuenta. */
const STATUSES: Record<PlatformAccountStatus, { text: string; class: string }> = {
  WithoutSubscription: { get text() { return tx('platform.noPlan'); }, class: 'is-info' },
  Test: { get text() { return tx('platform.trial'); }, class: 'is-info' },
  Active: { get text() { return tx('common.activePlan'); }, class: 'is-ok' },
  Expired: { text: 'Expired', class: 'is-warn' },
  Canceled: { text: 'Canceled', class: 'is-err' },
  Suspended: { text: 'Suspended', class: 'is-err' },
  Unknown: { get text() { return tx('platform.review'); }, class: 'is-warn' },
};

/**
 * Cuentas cliente: indicadores, búsqueda y detalle de períodos y pagos; cada consulta queda auditada. Los importes son
 * de períodos aplicados, no ingresos conciliados. Quien resuelve pagos puede rehabilitar los períodos bloqueados por una
 * devolución, disputa o reversión, una vez revisadas todas las incidencias de la cuenta.
 */
@Component({
  selector: 'app-platform-accounts',
  imports: [TxPipe, 
    DatePipe,
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    IconComponent,
    ModalComponent,
    PlatformTrendsComponent,
  ],
  template: `
    <div class="flex flex-col gap-4">
      @if (summary(); as r) {
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">{{ 'platform.activePlan' | tx }}</span>
            <div class="ui-kpi-value">{{ r.activePlans }}</div>
            <span class="text-xs text-dim">{{ 'platform.trial2' | tx: { inTest: (r.inTest) } }}</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">{{ 'platform.expiredSuspended' | tx }}</span>
            <div class="ui-kpi-value">{{ r.expired + r.suspended }}</div>
            <span class="text-xs text-dim">{{ 'platform.canceled' | tx: { canceled: (r.canceled) } }}</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">{{ 'platform.paymentsReview' | tx }}</span>
            <div class="ui-kpi-value">{{ r.pendingVouchers + r.attemptsWithoutApply }}</div>
            <span class="text-xs text-dim">{{ 'platform.unknownResult2' | tx: { ambiguousAttempts: (r.ambiguousAttempts) } }}</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">{{ 'platform.periodsMonth' | tx }}</span>
            <div class="ui-kpi-value">S/ {{ r.monthAppliedPeriodAmount | number: '1.2-2' }}</div>
            <span class="text-xs text-dim"
              >{{ 'platform.appliedNotReconciled' | tx: { monthAppliedPeriods: (r.monthAppliedPeriods) } }}</span
            >
          </article>
        </div>
      }

      <app-platform-trends />

      <section class="ui-card" aria-labelledby="accounts-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="building-2" [size]="17" /></span>
          <h2 class="ui-card-title min-w-0 flex-1" id="accounts-title">{{ 'platform.accounts' | tx }}</h2>
        </div>
        <form
          class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-[2fr_1fr_auto_auto]"
          [formGroup]="filters"
          (ngSubmit)="search()"
        >
          <div class="ui-field">
            <label class="ui-label" for="cp-text">{{ 'platform.nameEmail' | tx }}</label>
            <input id="cp-text" class="ui-input" formControlName="text" autocomplete="off" />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="cp-status">{{ 'common.status' | tx }}</label>
            <select id="cp-status" class="ui-select" formControlName="status">
              <option value="">{{ 'common.all' | tx }}</option>
              @for (e of statuses; track e.value) {
                <option [value]="e.value">{{ e.text }}</option>
              }
            </select>
          </div>
          <label class="ui-check self-end pb-3">
            <input type="checkbox" formControlName="expiring" />{{ 'platform.expire30Days' | tx }}
          </label>
          <div class="flex items-end">
            <button type="submit" class="ui-btn ui-btn-primary w-full">
              <app-icon name="search" [size]="16" />{{ 'common.search' | tx }}
            </button>
          </div>
        </form>
        @if (error(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (page(); as p) {
          @if (p.items.length === 0) {
            <div class="ui-empty">{{ 'platform.thereAreNoAccountsThose' | tx }}</div>
          } @else {
            <div class="ui-table-wrap">
              <table class="ui-table">
                <thead>
                  <tr>
                    <th>{{ 'platform.account' | tx }}</th>
                    <th>{{ 'common.status' | tx }}</th>
                    <th>{{ 'common.plan' | tx }}</th>
                    <th>{{ 'common.expires' | tx }}</th>
                    <th class="is-num">{{ 'platform.vouchers' | tx }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of p.items; track c.publicId) {
                    <tr>
                      <td>
                        <div class="font-medium">{{ c.name }}</div>
                        <div class="text-xs text-dim">{{ c.contactEmail ?? '' }}</div>
                      </td>
                      <td>
                        <span class="ui-status" [class]="'ui-status ' + status(c.status).class">{{
                          status(c.status).text
                        }}</span>
                      </td>
                      <td>{{ c.planName ?? '—' }}</td>
                      <td>{{ c.expiresAt ? (c.expiresAt | date: 'dd/MM/yyyy') : '—' }}</td>
                      <td class="is-num">{{ c.pendingVouchers }}</td>
                      <td>
                        <button
                          class="ui-btn ui-btn-ghost ui-btn-sm"
                          type="button"
                          (click)="view(c)"
                        >
                          <app-icon name="eye" [size]="15" />{{ 'platform.detail' | tx }}
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="ui-pager">
            <span>{{ 'platform.accountsPage' | tx: { total: (p.total), pageNumber: (p.pageNumber) } }}</span>
            <div class="flex gap-1">
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.pageNumber <= 1"
                (click)="irA(p.pageNumber - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />{{ 'common.previous' | tx }}</button
              ><button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.pageNumber * p.size >= p.total"
                (click)="irA(p.pageNumber + 1)"
              >
                {{ 'common.next' | tx }}<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        } @else {
          <div class="ui-empty">{{ 'common.loading' | tx }}</div>
        }
      </section>
    </div>

    <app-modal
      [(isOpen)]="openDetail"
      [title]="account()?.name ?? 'Cuenta'"
      [subtitle]="'extra.subscribedPeriodsVerifiedPaymentsWithout' | tx"
      width="lg"
    >
      @if (detailError(); as e) {
        <div class="ui-alert is-err" role="alert">{{ e }}</div>
      }
      <h3 class="mb-2 text-sm font-semibold">{{ 'platform.periods' | tx }}</h3>
      @if (periods().length === 0) {
        <p class="text-sm text-muted">{{ 'platform.noPeriods' | tx }}</p>
      } @else {
        <div class="ui-table-wrap mb-4">
          <table class="ui-table">
            <thead>
              <tr>
                <th>{{ 'common.plan' | tx }}</th>
                <th>{{ 'common.from' | tx }}</th>
                <th>{{ 'common.to' | tx }}</th>
                <th class="is-num">{{ 'common.amount' | tx }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (pe of periods(); track $index) {
                <tr>
                  <td>{{ pe.planName }} · {{ pe.cycle === 'Annual' ? 'annual' : 'mensual' }}</td>
                  <td>{{ pe.start | date: 'dd/MM/yyyy' }}</td>
                  <td>{{ pe.end | date: 'dd/MM/yyyy' }}</td>
                  <td class="is-num">{{ pe.currency }} {{ pe.amount | number: '1.2-2' }}</td>
                  <td>
                    @if (pe.blockedByPayment) {
                      <span class="ui-status is-err">{{ 'platform.blockedPayment' | tx }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (blocked() > 0) {
        <div class="mb-4 rounded-lg border border-line bg-surface-2 p-3">
          <p class="m-0 text-sm">
            <strong>{{ 'platform.currentPeriodSBlockedPayment' | tx: { blocked: (blocked()) } }}</strong>
            {{ 'platform.reinstateThemWhenIssueResolved' | tx }}
          </p>
          @if (canResolver()) {
            <div class="ui-field mt-3">
              <label class="ui-label" for="cp-reinstate">{{ 'platform.reasonWhatWasResolved' | tx }}</label>
              <textarea
                id="cp-reinstate"
                class="ui-input min-h-16"
                maxlength="500"
                [(ngModel)]="reason"
              ></textarea>
            </div>
            <button
              class="ui-btn ui-btn-primary ui-btn-sm mt-2"
              type="button"
              [disabled]="busy() || !reason.trim()"
              (click)="reinstate()"
            >
              <app-icon name="shield-check" [size]="15" />{{ 'platform.reinstatePeriods' | tx }}
            </button>
          }
        </div>
      }
      <h3 class="mb-2 text-sm font-semibold">{{ 'platform.payments' | tx }}</h3>
      @if (payments().length === 0) {
        <p class="text-sm text-muted">
          {{ 'platform.noGatewayPaymentsTransfersAre' | tx }}
        </p>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <thead>
              <tr>
                <th>{{ 'common.date' | tx }}</th>
                <th>{{ 'platform.method' | tx }}</th>
                <th class="is-num">{{ 'common.amount' | tx }}</th>
                <th>{{ 'platform.state' | tx }}</th>
              </tr>
            </thead>
            <tbody>
              @for (pa of payments(); track pa.paymentId) {
                <tr>
                  <td>{{ pa.verifiedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>{{ pa.method }}</td>
                  <td class="is-num">{{ pa.currency }} {{ pa.amount | number: '1.2-2' }}</td>
                  <td>{{ state(pa) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="openDetail.set(false)">
          {{ 'common.close' | tx }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAccountsComponent {
  private readonly api = inject(PlatformApi);
  private readonly access = inject(PlatformAccessService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly statuses = Object.entries(STATUSES).map(([value, e]) => ({
    value,
    text: e.text,
  }));
  protected readonly filters = inject(NonNullableFormBuilder).group({
    text: '',
    status: '' as PlatformAccountStatus | '',
    expiring: false,
  });
  protected readonly summary = signal<PlatformSummary | null>(null);
  protected readonly page = signal<Page<PlatformAccount> | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly openDetail = signal(false);
  protected readonly account = signal<PlatformAccount | null>(null);
  protected readonly periods = signal<AccountPeriod[]>([]);
  protected readonly payments = signal<AccountPayment[]>([]);
  protected readonly detailError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected reason = '';
  private pageNumber = 1;

  /** Períodos que aún no terminan y siguen bloqueados por una incidencia de pago. */
  protected readonly blocked = computed(
    () =>
      this.periods().filter((p) => p.blockedByPayment && Date.parse(p.end) > Date.now()).length,
  );
  protected readonly canResolver = computed(() =>
    this.access.permissions().has(PLATFORM_PERMISSIONS.paymentsResolver),
  );

  constructor() {
    this.api.summary().subscribe({
      next: (r) => this.summary.set(r),
      error: (e) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadIndicators'))),
    });
    this.load();
  }

  protected status(status: PlatformAccountStatus) {
    return STATUSES[status] ?? STATUSES.Unknown;
  }

  protected state(p: AccountPayment): string {
    if (p.disputeDetected) return tx('platform.dispute');
    if (p.reversalDetected) return tx('platform.reversed');
    if (p.returnedCents > 0) return tx('platform.refundedS', { toFixed: (p.returnedCents / 100).toFixed(2) });
    if (p.requiredReview) return tx('platform.underReview');
    return p.appliedPeriod ? tx('platform.applied') : tx('platform.pendingApplication');
  }

  protected search(): void {
    this.pageNumber = 1;
    this.load();
  }

  protected irA(number: number): void {
    this.pageNumber = number;
    this.load();
  }

  protected async reinstate(): Promise<void> {
    const c = this.account();
    const reason = this.reason.trim();
    if (!c || !reason) return;
    const ok = await this.confirm.ask({
      title: tx('platform.reinstatePeriods2'),
      message: tx('platform.willUseItsCurrentPlan', { name: c.name }),
      accept: tx('platform.yesReinstate'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.reinstatePeriods(c.publicId, reason).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.show(tx('platform.periodsReinstated'), 'ok');
        this.view(c);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.detailError.set(errorMessage(e, tx('platform.couldNotReinstated')));
      },
    });
  }

  protected view(c: PlatformAccount): void {
    this.reason = '';
    this.account.set(c);
    this.periods.set([]);
    this.payments.set([]);
    this.detailError.set(null);
    this.openDetail.set(true);
    const error = (e: unknown) =>
      this.detailError.set(errorMessage(e, tx('platform.weCouldNotLoadDetail')));
    this.api
      .accountPeriods(c.publicId)
      .subscribe({ next: (p) => this.periods.set(p.items), error });
    this.api.accountPayments(c.publicId).subscribe({ next: (p) => this.payments.set(p.items), error });
  }

  private load(): void {
    const f = this.filters.getRawValue();
    this.error.set(null);
    this.api
      .accounts({
        text: f.text,
        status: f.status,
        expireInDays: f.expiring ? 30 : null,
        pageNumber: this.pageNumber,
        size: SIZE,
      })
      .subscribe({
        next: (p) => this.page.set(p),
        error: (e) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadAccounts'))),
      });
  }
}
