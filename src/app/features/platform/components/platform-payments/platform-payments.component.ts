import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PaymentAttemptStatus } from '../../../../core/services/api/checkout.api';
import {
  PlatformIncident,
  PendingAttempt,
  PlatformApi,
  PendingVoucher,
  ResolvedVoucher,
} from '../../../../core/services/api/platform.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { saveFile } from '../../../../core/utils/files';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Texto claro de cada estado de intento. */
const STATUSES: Record<PaymentAttemptStatus, string> = {
  Preparing: 'Preparing',
  get Prepared() { return tx('platform.waitingPayment'); },
  get UnknownResult() { return tx('platform.unknownResult'); },
  get Reserved() { return tx('platform.renewalReserved'); },
  get ClosedWithoutPayment() { return tx('platform.closedWithoutPayment'); },
  get RequiresAuthentication() { return tx('platform.requires3ds'); },
};

/**
 * Pagos de plataforma: intentos sin período aplicado (conciliar con la referencia del proveedor o cerrar sin cobro) y
 * vouchers de transferencia por revisar. Ninguna acción devuelve ni cobra dinero: conciliar registra un pago que la API
 * verifica con el proveedor; cerrar solo deja de bloquear la cuenta y un cobro tardío queda en revisión.
 */
@Component({
  selector: 'app-platform-payments',
  imports: [TxPipe, DatePipe, DecimalPipe, FormsModule, IconComponent, ModalComponent],
  template: `
    <div class="flex flex-col gap-4">
      <section class="ui-card" aria-labelledby="attempts-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="clock-3" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="attempts-title">
              {{ 'platform.paymentAttemptsWithoutAppliedPeriod' | tx }}
            </h2>
            <div class="ui-card-subtitle">
              {{ 'platform.unknownResultNotRetriedReconciled' | tx }}
            </div>
          </div>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="loadAttempts()">
            <app-icon name="rotate-ccw" [size]="15" />{{ 'common.refresh' | tx }}
          </button>
        </div>
        @if (attemptsError(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (attempts().length === 0) {
          <div class="ui-empty">{{ 'platform.thereAreNoPendingAttempts' | tx }}</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>{{ 'platform.account' | tx }}</th>
                  <th>{{ 'platform.method' | tx }}</th>
                  <th>{{ 'common.status' | tx }}</th>
                  <th class="is-num">{{ 'common.amount' | tx }}</th>
                  <th>{{ 'common.expires' | tx }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (i of attempts(); track i.attemptId) {
                  <tr>
                    <td>{{ i.account }}</td>
                    <td>{{ i.method }}</td>
                    <td>{{ status(i.status) }}</td>
                    <td class="is-num">S/ {{ i.amount | number: '1.2-2' }}</td>
                    <td>{{ i.expiresAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="open(i, 'reconcile')"
                      >
                        {{ 'platform.reconcile' | tx }}
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="open(i, 'close')"
                      >
                        {{ 'platform.closeWithoutCharge' | tx }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="vouchers-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="banknote" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="vouchers-title">
              {{ 'platform.transferVouchersReview' | tx }}
            </h2>
            <div class="ui-card-subtitle">
              {{ 'platform.approveOnlyAfterVerifyingTransaction' | tx }}
            </div>
          </div>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="loadVouchers()">
            <app-icon name="rotate-ccw" [size]="15" />{{ 'common.refresh' | tx }}
          </button>
        </div>
        @if (errorVouchers(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (vouchers().length === 0) {
          <div class="ui-empty">{{ 'platform.thereAreNoPendingVouchers' | tx }}</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>{{ 'platform.account' | tx }}</th>
                  <th>{{ 'common.plan' | tx }}</th>
                  <th class="is-num">{{ 'common.amount' | tx }}</th>
                  <th>{{ 'platform.destination' | tx }}</th>
                  <th>{{ 'platform.received' | tx }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (v of vouchers(); track v.publicId) {
                  <tr>
                    <td>{{ v.nameAccount }}</td>
                    <td>{{ v.plan }} · {{ v.cycle }}</td>
                    <td class="is-num">S/ {{ v.amount | number: '1.2-2' }}</td>
                    <td>{{ v.destination?.entity ?? '—' }} {{ v.destination?.accountNumber ?? '' }}</td>
                    <td>{{ v.receivedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="download(v)"
                      >
                        <app-icon name="download" [size]="15" />{{ 'platform.voucher' | tx }}
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="openVoucher(v)"
                      >
                        {{ 'platform.resolve' | tx }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="incidents-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon" style="--kpi-color: var(--err); --kpi-bg: var(--err-bg)"
            ><app-icon name="shield-alert" [size]="17"
          /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="incidents-title">{{ 'platform.refundsDisputes' | tx }}</h2>
            <div class="ui-card-subtitle">
              {{ 'platform.affectedPeriodStaysBlockedRecording' | tx }}
            </div>
          </div>
        </div>
        @if (incidentsError(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (incidents().length === 0) {
          <div class="ui-empty">{{ 'platform.thereAreNoPendingIssues' | tx }}</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>{{ 'platform.account' | tx }}</th>
                  <th class="is-num">{{ 'common.amount' | tx }}</th>
                  <th>{{ 'platform.issue' | tx }}</th>
                  <th>{{ 'platform.paid' | tx }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (i of incidents(); track i.paymentId) {
                  <tr>
                    <td>{{ i.account }}</td>
                    <td class="is-num">{{ i.currency }} {{ i.amount | number: '1.2-2' }}</td>
                    <td>{{ incidentText(i) }}</td>
                    <td>{{ i.verifiedAt | date: 'dd/MM/yyyy' }}</td>
                    <td>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="openIncident(i)"
                      >
                        {{ 'platform.recordReview' | tx }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="resolved-title">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
          <h2 class="ui-card-title min-w-0 flex-1" id="resolved-title">{{ 'platform.resolvedVouchers' | tx }}</h2>
          <select
            class="ui-select w-auto"
            [attr.aria-label]="'platform.filterResolvedVouchers' | tx"
            (change)="filterResolved($event)"
          >
            <option value="">{{ 'platform.all' | tx }}</option>
            <option value="true">{{ 'platform.approved2' | tx }}</option>
            <option value="false">{{ 'common.rejected' | tx }}</option>
          </select>
        </div>
        @if (resolvedItems().length === 0) {
          <div class="ui-empty">{{ 'platform.noResolvedVouchers' | tx }}</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>{{ 'platform.account' | tx }}</th>
                  <th>{{ 'common.plan' | tx }}</th>
                  <th class="is-num">{{ 'common.amount' | tx }}</th>
                  <th>{{ 'common.result' | tx }}</th>
                  <th>{{ 'platform.resolved' | tx }}</th>
                  <th>{{ 'common.reason' | tx }}</th>
                </tr>
              </thead>
              <tbody>
                @for (v of resolvedItems(); track v.publicId) {
                  <tr>
                    <td>{{ v.nameAccount }}</td>
                    <td>{{ v.plan }} · {{ v.cycle }}</td>
                    <td class="is-num">S/ {{ v.amount | number: '1.2-2' }}</td>
                    <td>
                      <span
                        class="ui-status"
                        [class.is-ok]="v.approved"
                        [class.is-err]="!v.approved"
                        >{{ v.approved ? ('platform.approved' | tx) : 'Rejected' }}</span
                      >
                    </td>
                    <td>{{ v.resolvedAt ? (v.resolvedAt | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                    <td class="break-words">{{ v.reason ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>

    <app-modal
      [(isOpen)]="incidentModal"
      [title]="'extra.recordReview' | tx"
      [subtitle]="'extra.staysAuditPeriodBlockRemains' | tx"
    >
      <div class="ui-field">
        <label class="ui-label" for="incident-reason">{{ 'platform.whatCheckedWhatWillDone' | tx }}</label>
        <textarea
          id="incident-reason"
          class="ui-input min-h-20"
          maxlength="500"
          [(ngModel)]="reason"
        ></textarea>
      </div>
      @if (errorModal(); as e) {
        <div class="ui-alert is-err mt-3" role="alert">{{ e }}</div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="incidentModal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy() || !reason.trim()"
          (click)="confirmIncident()"
        >
          {{ 'common.continue' | tx }}
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="attemptModal"
      [title]="action() === 'close' ? ('platform.closeAttemptWithoutCharge' | tx) : ('platform.reconcilePayment' | tx)"
      [subtitle]="
        action() === 'close'
          ? ('platform.onlyIfCheckedProviderThere' | tx)
          : ('extra.useProviderReferenceSystemChecks' | tx)
      "
    >
      <div class="flex flex-col gap-3">
        @if (action() === 'reconcile') {
          <div class="ui-field">
            <label class="ui-label" for="reconcile-reference">{{ 'platform.providerReference' | tx }}</label>
            <input
              id="reconcile-reference"
              class="ui-input"
              autocomplete="off"
              maxlength="100"
              [(ngModel)]="reference"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="attempt-reason">{{ 'platform.reasonWhatChecked' | tx }}</label>
          <textarea
            id="attempt-reason"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
          ></textarea>
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="attemptModal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="
            busy() || !reason.trim() || (action() === 'reconcile' && !reference.trim())
          "
          (click)="confirmAttempt()"
        >
          {{ 'common.continue' | tx }}
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="modalVoucher"
      [title]="'extra.resolveVoucher' | tx"
      [subtitle]="'extra.approvingRecordsPaymentActivatesPlan' | tx"
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-4">
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="approve()"
              (change)="approve.set(true)"
            />{{ 'platform.approve' | tx }}</label
          >
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="!approve()"
              (change)="approve.set(false)"
            />{{ 'platform.reject' | tx }}</label
          >
        </div>
        @if (approve()) {
          <div class="ui-field">
            <label class="ui-label" for="voucher-bank">{{ 'platform.bankWhereVerifiedTransaction' | tx }}</label>
            <input id="voucher-bank" class="ui-input" maxlength="100" [(ngModel)]="bank" />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-reference">{{ 'platform.transactionNumber' | tx }}</label>
            <input
              id="voucher-reference"
              class="ui-input"
              maxlength="100"
              [(ngModel)]="operation"
            />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-amount">{{ 'platform.amountReceivedS' | tx }}</label>
            <input
              id="voucher-amount"
              class="ui-input"
              inputmode="decimal"
              maxlength="12"
              [(ngModel)]="amount"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="voucher-reason">{{ 'platform.reasonComment' | tx }}</label>
          <textarea
            id="voucher-reason"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
          ></textarea>
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalVoucher.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="
            busy() ||
            !reason.trim() ||
            (approve() && (!bank.trim() || !operation.trim() || !amount.trim()))
          "
          (click)="confirmVoucher()"
        >
          {{ 'common.continue' | tx }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformPaymentsComponent {
  private readonly api = inject(PlatformApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly attempts = signal<PendingAttempt[]>([]);
  protected readonly vouchers = signal<PendingVoucher[]>([]);
  protected readonly attemptsError = signal<string | null>(null);
  protected readonly errorVouchers = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly attemptModal = signal(false);
  protected readonly action = signal<'reconcile' | 'close'>('reconcile');
  private attempt: PendingAttempt | null = null;
  protected reference = '';
  protected reason = '';

  protected readonly modalVoucher = signal(false);
  protected readonly approve = signal(true);
  private voucher: PendingVoucher | null = null;
  protected bank = '';
  protected operation = '';
  protected amount = '';

  protected readonly incidents = signal<PlatformIncident[]>([]);
  protected readonly incidentsError = signal<string | null>(null);
  protected readonly resolvedItems = signal<ResolvedVoucher[]>([]);
  protected readonly incidentModal = signal(false);
  private incident: PlatformIncident | null = null;

  constructor() {
    this.loadAttempts();
    this.loadVouchers();
    this.loadIncidents();
    this.loadResolved(null);
  }

  private loadIncidents(): void {
    this.incidentsError.set(null);
    this.api.incidents().subscribe({
      next: (p) => this.incidents.set(p.items),
      error: (e) =>
        this.incidentsError.set(errorMessage(e, tx('platform.weCouldNotLoadIssues'))),
    });
  }

  private loadResolved(approved: boolean | null): void {
    this.api.resolvedVouchers(approved).subscribe({
      next: (p) => this.resolvedItems.set(p.items),
      error: () => this.resolvedItems.set([]),
    });
  }

  protected filterResolved(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.loadResolved(value === '' ? null : value === 'true');
  }

  protected incidentText(i: PlatformIncident): string {
    const parts: string[] = [];
    if (i.dispute) parts.push('Disputa');
    if (i.reversion) parts.push(tx('platform.reversal'));
    if (i.returnedCents > 0)
      parts.push(tx('platform.refund', { toFixed: (i.returnedCents / 100).toFixed(2) }));
    return parts.join(' · ') || tx('platform.review');
  }

  protected openIncident(i: PlatformIncident): void {
    this.incident = i;
    this.reason = '';
    this.errorModal.set(null);
    this.incidentModal.set(true);
  }

  protected async confirmIncident(): Promise<void> {
    const i = this.incident;
    if (!i) return;
    const ok = await this.confirm.ask({
      title: tx('platform.recordReview2'),
      message: tx('platform.reviewPaymentWillRecordedPeriod', { account: i.account }),
      accept: tx('common.yesRegister'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.reviewIncident(i.paymentId, this.reason.trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.incidentModal.set(false);
        this.toast.show(tx('platform.reviewRecorded'), 'ok');
        this.loadIncidents();
      },
      error: (e) => {
        this.busy.set(false);
        this.errorModal.set(errorMessage(e, tx('platform.reviewCouldNotRecorded')));
      },
    });
  }

  loadAttempts(): void {
    this.attemptsError.set(null);
    this.api.pendingAttempts().subscribe({
      next: (p) => this.attempts.set(p.items),
      error: (e) => this.attemptsError.set(errorMessage(e, tx('platform.weCouldNotLoadAttempts'))),
    });
  }

  loadVouchers(): void {
    this.errorVouchers.set(null);
    this.api.pendingVouchers().subscribe({
      next: (p) => this.vouchers.set(p.items),
      error: (e) => this.errorVouchers.set(errorMessage(e, tx('platform.weCouldNotLoadVouchers'))),
    });
  }

  protected status(status: PaymentAttemptStatus): string {
    return STATUSES[status] ?? status;
  }

  protected open(attempt: PendingAttempt, action: 'reconcile' | 'close'): void {
    this.attempt = attempt;
    this.action.set(action);
    this.reference = '';
    this.reason = '';
    this.errorModal.set(null);
    this.attemptModal.set(true);
  }

  protected async confirmAttempt(): Promise<void> {
    const attempt = this.attempt;
    if (!attempt) {
      return;
    }
    const close = this.action() === 'close';
    const ok = await this.confirm.ask({
      title: close ? tx('platform.closeAttemptWithoutCharge2') : tx('platform.reconcilePayment2'),
      message: close
        ? tx('platform.attemptSConfirmCheckedProvider', { account: attempt.account, toFixed: attempt.amount.toFixed(2) })
        : tx('platform.referenceWillCheckedProviderIf', { account: attempt.account }),
      accept: close ? tx('platform.yesClose') : tx('platform.yesReconcile'),
      danger: close,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.errorModal.set(null);
    const action = close
      ? this.api.closeAttempt(attempt.orderId, this.reason.trim())
      : this.api.reconcile(attempt.orderId, this.reference.trim(), this.reason.trim());
    action.subscribe({
      next: () => {
        this.busy.set(false);
        this.attemptModal.set(false);
        this.toast.show(close ? tx('platform.attemptClosed') : tx('platform.paymentReconciled'), 'ok');
        this.loadAttempts();
      },
      error: (e) => {
        this.busy.set(false);
        this.errorModal.set(errorMessage(e, tx('platform.operationCouldNotCompleted')));
      },
    });
  }

  protected download(v: PendingVoucher): void {
    this.api.voucherFile(v.publicId).subscribe({
      next: (response) => saveFile(response, 'voucher'),
      error: (e) =>
        this.toast.show(errorMessage(e, tx('platform.weCouldNotDownloadVoucher')), 'err'),
    });
  }

  protected openVoucher(v: PendingVoucher): void {
    this.voucher = v;
    this.approve.set(true);
    this.bank = v.destination?.entity ?? '';
    this.operation = '';
    this.amount = v.amount.toFixed(2);
    this.reason = '';
    this.errorModal.set(null);
    this.modalVoucher.set(true);
  }

  protected async confirmVoucher(): Promise<void> {
    const v = this.voucher;
    if (!v) {
      return;
    }
    const approve = this.approve();
    const amount = approve ? Number(this.amount.replace(',', '.')) : null;
    if (approve && (amount === null || !Number.isFinite(amount) || amount <= 0)) {
      this.errorModal.set(tx('platform.enterAmountReceived'));
      return;
    }
    const ok = await this.confirm.ask({
      title: approve ? tx('platform.approveVoucher') : tx('platform.rejectVoucher'),
      message: approve
        ? tx('platform.confirmVerifiedSFromBank', { toFixed: amount!.toFixed(2), nameAccount: v.nameAccount })
        : tx('platform.willNotifiedGivenReason', { nameAccount: v.nameAccount }),
      accept: approve ? tx('platform.yesApprove') : tx('platform.yesReject'),
      danger: !approve,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.errorModal.set(null);
    this.api
      .resolveVoucher(v.publicId, {
        approve,
        reason: this.reason.trim(),
        bankEntity: approve ? this.bank.trim() : null,
        bankReference: approve ? this.operation.trim() : null,
        confirmedAmount: amount,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modalVoucher.set(false);
          this.toast.show(approve ? tx('platform.voucherApproved') : tx('platform.voucherRejected'), 'ok');
          this.loadVouchers();
          this.loadResolved(null);
        },
        error: (e) => {
          this.busy.set(false);
          this.errorModal.set(errorMessage(e, tx('platform.voucherCouldNotResolved')));
        },
      });
  }
}
