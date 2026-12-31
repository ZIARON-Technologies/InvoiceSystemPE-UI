import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { APP_NAME } from '../../../../core/config/app.constants';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { IzipayService } from '../../../../core/services/payments/izipay.service';
import {
  OrderTerms,
  CheckoutApi,
  DestinationAccount,
  PaymentAvailability,
  TransferInformation,
  OrderSummary,
  ofTerms,
} from '../../../../core/services/api/checkout.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Estado visible de una orden: texto claro y color. */
interface VisibleStatus {
  text: string;
  tone: 'ok' | 'info' | 'warn' | 'err';
}

/** Formatos que acepta la API para el voucher. */
const VOUCHER_TYPES = ['image/png', 'image/jpeg'];

/**
 * Órdenes del titular con su estado real y una sola acción principal: pagar con Izipay (tarjeta o Yape) o por
 * transferencia, cada medio solo si la API lo informa habilitado; activar sin costo (importe cero) o quitar un cupón.
 * Una orden con un intento de pago en curso no se vuelve a pagar: se consulta. El plan figura activo solo cuando la API
 * informa el período aplicado (la respuesta del formulario de pago no activa nada).
 */
@Component({
  selector: 'app-orders',
  imports: [TxPipe, DatePipe, DecimalPipe, IconComponent, ModalComponent],
  template: `
    <section class="ui-card" aria-labelledby="orders-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="receipt-text" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="orders-title">{{ 'subscriptions.orders' | tx }}</h2>
          <div class="ui-card-subtitle">{{ 'subscriptions.planActivatedAsSoonAs' | tx }}</div>
        </div>
        <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="load()">
          <app-icon name="rotate-ccw" [size]="15" />{{ 'common.refresh' | tx }}
        </button>
      </div>

      @if (error(); as message) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
          </div>
        </div>
      } @else if (orders() === null) {
        <div class="ui-empty">{{ 'subscriptions.loadingOrders' | tx }}</div>
      } @else if (orders()!.length === 0) {
        <div class="ui-empty">{{ 'subscriptions.haveNoOrdersYetChoose' | tx }}</div>
      } @else {
        @if (!paymentMethodHas() && pendingHas()) {
          <div class="border-b border-line px-[1.15rem] py-3">
            <div class="ui-alert is-info">
              <app-icon name="info" [size]="17" /><span
                >{{ 'subscriptions.verySoonWillAblePay' | tx }}</span
              >
            </div>
          </div>
        }
        <ul class="m-0 flex list-none flex-col p-0">
          @for (r of orders()!; track r.order.publicId) {
            @let e = status(r);
            @let p = step(r);
            <li class="flex flex-col gap-3 border-b border-line px-[1.15rem] py-4 last:border-b-0">
              <div class="flex flex-wrap items-start gap-3">
                <div class="min-w-0 flex-1">
                  <strong class="block">
                    {{ r.order.planName }}{{ r.order.proposalOf ? ('subscriptions.custom' | tx) : '' }} ·
                    {{ r.order.cycle === 'Annual' ? 'annual' : 'mensual' }}
                    @if (r.order.changeOnFinish !== null) {
                      ·
                      {{
                        r.order.changeOnFinish ? ('subscriptions.fromNextPeriod' | tx) : ('subscriptions.immediateChange' | tx)
                      }}
                    }
                  </strong>
                  <span class="text-sm text-muted">
                    {{ 'subscriptions.created' | tx: { createdAt: (r.order.createdAt | date: 'dd/MM/yyyy HH:mm') } }}
                    @if (r.coupon; as c) {
                      {{ 'subscriptions.couponS' | tx: { code: (c.code), discount: (c.discount | number: '1.2-2') } }}
                    }
                    @if (r.start && r.end) {
                      {{ 'subscriptions.validFrom' | tx: { start: (r.start | date: 'dd/MM/yyyy'), end: (r.end | date: 'dd/MM/yyyy') } }}
                    }
                  </span>
                </div>
                <div class="text-right">
                  <div class="font-display text-xl font-semibold">
                    S/ {{ r.order.amount | number: '1.2-2' }}
                  </div>
                  <span class="ui-status" [class]="'ui-status is-' + e.tone">{{ e.text }}</span>
                </div>
              </div>

              @if (p > 0) {
                <ol
                  class="m-0 grid list-none grid-cols-3 gap-2 p-0 text-xs"
                  [attr.aria-label]="'subscriptions.orderProgress' | tx"
                >
                  @for (t of steps; track t; let i = $index) {
                    <li class="flex flex-col gap-1">
                      <span
                        class="h-1.5 rounded-full"
                        [class.bg-primary]="i < p"
                        [class.bg-surface-2]="i >= p"
                      ></span>
                      <span [class.text-muted]="i >= p" [class.font-semibold]="i === p - 1">{{
                        t
                      }}</span>
                    </li>
                  }
                </ol>
              }

              @if (r.voucher?.approved === false && r.voucher?.resolutionReason) {
                <span class="text-sm text-err">{{ 'subscriptions.reason' | tx: { resolutionReason: (r.voucher!.resolutionReason) } }}</span>
              }

              <div class="flex flex-wrap justify-end gap-2">
                @if (canApplyWithoutCharge(r)) {
                  <button
                    class="ui-btn ui-btn-primary max-sm:w-full"
                    type="button"
                    [disabled]="busy()"
                    (click)="applyWithoutCharge(r)"
                  >
                    <app-icon name="circle-check" [size]="16" />{{ 'subscriptions.activateNoCost' | tx }}
                  </button>
                } @else if (canPay(r)) {
                  @if (methods()?.configuredTestIzipay) {
                    <button
                      class="ui-btn ui-btn-primary max-sm:w-full"
                      type="button"
                      [disabled]="busy()"
                      (click)="payIzipay(r)"
                    >
                      <app-icon name="credit-card" [size]="16" />{{ 'subscriptions.payCardYape' | tx }}
                    </button>
                  }
                  @if (methods()?.configuredTransfer) {
                    <button
                      class="ui-btn max-sm:w-full"
                      [class.ui-btn-primary]="!methods()?.configuredTestIzipay"
                      [class.ui-btn-ghost]="methods()?.configuredTestIzipay"
                      type="button"
                      [disabled]="busy()"
                      (click)="openTransfer(r)"
                    >
                      <app-icon name="banknote" [size]="16" />{{ 'subscriptions.payTransfer' | tx }}
                    </button>
                  }
                } @else if (paymentInProgress(r)) {
                  <button
                    class="ui-btn ui-btn-ghost max-sm:w-full"
                    type="button"
                    [disabled]="busy()"
                    (click)="queryPayment(r)"
                  >
                    <app-icon name="rotate-ccw" [size]="15" />{{ 'subscriptions.checkPayment' | tx }}
                  </button>
                }
                @if (r.couponStatus === 'Reserved' && !r.verifiedPayment && !r.voucher) {
                  <button
                    class="ui-btn ui-btn-ghost max-sm:w-full"
                    type="button"
                    [disabled]="busy()"
                    (click)="releaseCoupon(r)"
                  >
                    {{ 'subscriptions.removeCoupon' | tx }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>

    <app-modal
      [(isOpen)]="isTransferOpen"
      [title]="'subscriptions.payTransfer' | tx"
      [subtitle]="'extra.transferExactAmountSendVoucher' | tx"
    >
      @if (selection(); as r) {
        <div class="flex flex-col gap-4">
          <p class="m-0 text-sm">
            {{ 'subscriptions.amountTransfer' | tx }}
            <strong class="font-display text-lg">S/ {{ r.order.amount | number: '1.2-2' }}</strong>
          </p>
          @if (transfer(); as t) {
            <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
              <legend class="ui-label mb-1">{{ 'subscriptions.destinationAccount' | tx }}</legend>
              @for (c of t.accounts; track c.publicId) {
                <label class="ui-check items-start rounded-lg border border-line p-3">
                  <input
                    type="radio"
                    name="destino"
                    [checked]="destination() === c.publicId"
                    (change)="destination.set(c.publicId)"
                  />
                  <span class="min-w-0 break-words text-text">
                    <strong>{{ c.entity }}</strong> · {{ c.currency }}<br />
                    {{ 'subscriptions.account' | tx: { accountNumber: (c.accountNumber) } }}
                    @if (c.cci) {
                      <br />CCI {{ c.cci }}
                    }
                    <br /><span class="text-muted">{{ 'subscriptions.holder' | tx: { holder: (c.holder) } }}</span>
                  </span>
                </label>
              }
            </fieldset>
            <div class="ui-field">
              <label class="ui-label" for="voucher-file"
                >{{ 'subscriptions.voucherPngJpgUpKb' | tx: { t: (maxKb(t)) } }}</label
              >
              <input
                id="voucher-file"
                class="ui-input"
                type="file"
                accept="image/png,image/jpeg"
                (change)="chooseFile($event, t)"
              />
            </div>
            <label class="ui-check">
              <input
                type="checkbox"
                [checked]="accepts()"
                (change)="accepts.set($any($event.target).checked)"
              />
              {{ 'subscriptions.iAcceptOrderTermsConfirm' | tx }}
            </label>
          } @else {
            <div class="ui-empty">{{ 'subscriptions.loadingAccounts' | tx }}</div>
          }
          @if (transferError(); as message) {
            <div class="ui-alert is-err" role="alert">
              <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
            </div>
          }
        </div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="isTransferOpen.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy() || !destination() || !file() || !accepts()"
          (click)="sendVoucher()"
        >
          <app-icon name="send" [size]="16" />{{ 'subscriptions.sendVoucher' | tx }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersComponent {
  private readonly api = inject(CheckoutApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly izipay = inject(IzipayService);
  private readonly auth = inject(AuthService);
  private readonly companies = inject(CompaniesApi);

  protected readonly steps = [tx('subscriptions.orderCreated'), 'Pago', tx('common.activePlan')];
  protected readonly paymentMethodHas = computed(
    () => !!this.methods()?.configuredTestIzipay || !!this.methods()?.configuredTransfer,
  );
  protected readonly pendingHas = computed(() =>
    (this.orders() ?? []).some((r) => this.canPay(r)),
  );

  protected readonly orders = signal<OrderSummary[] | null>(null);
  protected readonly methods = signal<PaymentAvailability | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly isTransferOpen = signal(false);
  protected readonly selection = signal<OrderSummary | null>(null);
  protected readonly transfer = signal<TransferInformation | null>(null);
  protected readonly destination = signal<string | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly accepts = signal(false);
  protected readonly transferError = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.error.set(null);
    this.api
      .paymentMethods()
      .subscribe({ next: (m) => this.methods.set(m), error: () => this.methods.set(null) });
    this.api.listOrders(1, 20).subscribe({
      // Primero lo que espera una acción del cliente; luego el resto por fecha.
      next: (page) =>
        this.orders.set(
          [...page.items].sort((a, b) => Number(this.canPay(b)) - Number(this.canPay(a))),
        ),
      error: (error) => this.error.set(errorMessage(error, tx('subscriptions.weCouldNotLoadOrders'))),
    });
  }

  /** Estado claro a partir de lo que informa la API (nunca de una respuesta del navegador). */
  protected status(r: OrderSummary): VisibleStatus {
    if (r.paymentIncident) {
      return { text: tx('subscriptions.paymentUnderReview'), tone: 'warn' };
    }
    if (r.verifiedPayment && r.start) {
      return { text: tx('subscriptions.planApplied'), tone: 'ok' };
    }
    if (r.verifiedPayment) {
      return { text: tx('subscriptions.paymentConfirmedApplyingPlan'), tone: 'info' };
    }
    if (r.couponStatus === 'Applied' && r.order.amount === 0) {
      return { text: tx('subscriptions.planApplied'), tone: 'ok' };
    }
    if (r.voucher?.reviewPending) {
      return { text: tx('subscriptions.voucherUnderReview'), tone: 'info' };
    }
    if (r.voucher?.approved === false) {
      return { text: tx('subscriptions.voucherRejected'), tone: 'err' };
    }
    switch (r.checkoutStatus) {
      case 'UnknownResult':
        return { text: tx('subscriptions.paymentConfirm'), tone: 'warn' };
      case 'RequiresAuthentication':
        return { text: tx('subscriptions.cardStillNeedsAuthentication'), tone: 'warn' };
      case 'ClosedWithoutPayment':
        return { text: tx('subscriptions.closedWithoutPayment'), tone: 'err' };
      case 'Preparing':
      case 'Prepared':
      case 'Reserved':
        return { text: tx('subscriptions.paymentProgress'), tone: 'info' };
      default:
        return r.couponStatus === 'Released'
          ? { text: tx('subscriptions.couponReleased'), tone: 'err' }
          : { text: tx('subscriptions.pendingPayment'), tone: 'warn' };
    }
  }

  /** Avance para la barra de pasos (0 = no se muestra: orden cerrada o sin pago posible). */
  protected step(r: OrderSummary): number {
    if ((r.verifiedPayment && r.start) || (r.couponStatus === 'Applied' && r.order.amount === 0)) {
      return 3;
    }
    if (r.checkoutStatus === 'ClosedWithoutPayment' || r.couponStatus === 'Released') {
      return 0;
    }
    return r.verifiedPayment || r.voucher?.reviewPending || this.paymentInProgress(r) ? 2 : 1;
  }

  /** Hay un intento de pago abierto: se consulta, nunca se repite. */
  protected paymentInProgress(r: OrderSummary): boolean {
    return (
      !r.verifiedPayment &&
      (r.checkoutStatus === 'Preparing' ||
        r.checkoutStatus === 'Prepared' ||
        r.checkoutStatus === 'UnknownResult')
    );
  }

  /** Solo órdenes sin intento, sin voucher y sin pago; una con cualquier intento se consulta, nunca se repite. */
  protected canPay(r: OrderSummary): boolean {
    return (
      r.order.amount > 0 &&
      !r.verifiedPayment &&
      r.checkoutStatus === null &&
      !r.voucher &&
      r.couponStatus !== 'Released'
    );
  }

  /** Orden de importe cero (cupón del 100%, cambio cubierto por el crédito o propuesta a medida sin costo). */
  protected canApplyWithoutCharge(r: OrderSummary): boolean {
    return (
      r.order.amount === 0 &&
      !r.verifiedPayment &&
      r.checkoutStatus === null &&
      ((r.coupon !== null && r.couponStatus === 'Reserved') ||
        r.order.changeOnFinish !== null ||
        r.order.proposalOf)
    );
  }

  protected async applyWithoutCharge(r: OrderSummary): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('subscriptions.applyPlanWithoutCharge'),
      message: tx('subscriptions.orderAmountS000', { planName: r.order.planName }),
      accept: tx('subscriptions.yesApply'),
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    if (r.order.changeOnFinish === null && r.order.proposalOf) {
      // Propuesta a medida de importe cero aceptada desde el acceso inicial.
      this.api.applyProposalWithoutCharge(r.order.publicId).subscribe(this.end(tx('subscriptions.planApplied2')));
      return;
    }
    const action =
      r.order.changeOnFinish !== null
        ? this.api.acceptChange(r.order)
        : this.api.applyCouponWithoutCharge(r.order.publicId, ofTerms(r.order, r.coupon));
    action.subscribe({
      next: () => {
        if (r.order.changeOnFinish !== null) {
          this.api.applyChangeWithoutCharge(r.order.publicId).subscribe(this.end(tx('subscriptions.changeApplied')));
        } else {
          this.end(tx('subscriptions.planApplied2')).next();
        }
      },
      error: (error: unknown) => this.end('').error(error),
    });
  }

  protected async releaseCoupon(r: OrderSummary): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('subscriptions.releaseCoupon'),
      message: tx('subscriptions.orderNoLongerHasCoupon', { planName: r.order.planName, code: r.coupon?.code ?? '' }),
      accept: tx('subscriptions.yesRelease'),
      danger: true,
    });
    if (ok) {
      this.busy.set(true);
      this.api.releaseCoupon(r.order.publicId).subscribe(this.end(tx('subscriptions.couponReleased2')));
    }
  }

  protected openTransfer(r: OrderSummary): void {
    this.selection.set(r);
    this.destination.set(null);
    this.file.set(null);
    this.accepts.set(false);
    this.transferError.set(null);
    this.transfer.set(null);
    this.isTransferOpen.set(true);
    this.api.transfer().subscribe({
      next: (t) => {
        this.transfer.set(t);
        this.destination.set(t.accounts.length === 1 ? t.accounts[0].publicId : null);
      },
      error: (error) =>
        this.transferError.set(
          errorMessage(error, tx('subscriptions.weCouldNotLoadDestination')),
        ),
    });
  }

  protected maxKb(t: TransferInformation): number {
    return Math.floor(t.maxBytesVoucher / 1024);
  }

  protected chooseFile(event: Event, t: TransferInformation): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.transferError.set(null);
    if (file && (!VOUCHER_TYPES.includes(file.type) || file.size > t.maxBytesVoucher)) {
      this.transferError.set(tx('subscriptions.choosePngJpgImageUp', { t: this.maxKb(t) }));
      this.file.set(null);
      return;
    }
    this.file.set(file);
  }

  protected async sendVoucher(): Promise<void> {
    const r = this.selection();
    const file = this.file();
    const destination = this.destination();
    const account: DestinationAccount | undefined = this.transfer()?.accounts.find(
      (c) => c.publicId === destination,
    );
    if (!r || !file || !destination || !account) {
      return;
    }
    const ok = await this.confirm.ask({
      title: tx('subscriptions.sendVoucher2'),
      message: tx('subscriptions.transferSPlanWillActivated', { toFixed: r.order.amount.toFixed(2), entity: account.entity }),
      accept: tx('common.yesSend'),
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.transferError.set(null);
    const terms: OrderTerms = ofTerms(r.order, r.coupon);
    const send = () =>
      this.api.sendVoucher(r.order.publicId, file, destination, terms).subscribe({
        next: () => {
          this.isTransferOpen.set(false);
          this.end(tx('subscriptions.voucherSentWeWillLet')).next();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.transferError.set(errorMessage(error, tx('subscriptions.weCouldNotSendVoucher')));
        },
      });
    // Un cambio de plan se acepta antes de pagarlo, con las condiciones calculadas por la API.
    if (r.order.changeOnFinish !== null) {
      this.api.acceptChange(r.order).subscribe({
        next: send,
        error: (error: unknown) => {
          this.busy.set(false);
          this.transferError.set(
            errorMessage(error, tx('subscriptions.planChangeNoLongerValid')),
          );
        },
      });
    } else {
      send();
    }
  }

  /** Abre el formulario de Izipay: prepara la sesión en la API (una sola por orden) y espera su confirmación. */
  protected async payIzipay(r: OrderSummary): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('subscriptions.payS', { toFixed: r.order.amount.toFixed(2) }),
      message: tx('extra.secureIzipayFormWillOpen', { planName: r.order.planName, cycle: r.order.cycle === 'Annual' ? tx('extra.annual') : tx('extra.monthly'), APP_NAME: APP_NAME }),
      accept: tx('subscriptions.yesPay'),
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    try {
      // Un cambio de plan se acepta antes de pagarlo, con las condiciones calculadas por la API.
      if (r.order.changeOnFinish !== null) {
        await firstValueFrom(this.api.acceptChange(r.order));
      }
      const [session, company] = await Promise.all([
        firstValueFrom(this.api.izipaySession(r.order.publicId, ofTerms(r.order, r.coupon))),
        firstValueFrom(this.companies.getCurrent()),
      ]);
      const user = this.auth.user();
      const response = await this.izipay.pay(session, {
        names: user?.names ?? company.legalName,
        surnames: [user?.paternalSurname, user?.maternalSurname].filter(Boolean).join(' '),
        email: user?.email ?? company.email ?? '',
        phone: company.phone ?? '',
        address: company.address,
        district: company.district,
        department: company.department,
        ruc: company.ruc,
      });
      if (response.code === '00') {
        this.toast.show(tx('subscriptions.paymentSentWeAreConfirming'), 'info');
        await this.waitConfirmation(r.order.publicId);
      } else {
        // Lo que diga el formulario no es definitivo: la orden queda para consultar, nunca para repetir.
        this.toast.show(
          response.messageUser || tx('subscriptions.paymentWasNotCompletedCheck'),
          'err',
        );
      }
    } catch (error) {
      this.toast.show(
        error instanceof Error && !('status' in error)
          ? error.message
          : errorMessage(error, tx('subscriptions.weCouldNotOpenPayment')),
        'err',
      );
    } finally {
      this.busy.set(false);
      this.load();
    }
  }

  /** Consulta el estado del pago en la API (no reintenta ningún cobro). */
  protected queryPayment(r: OrderSummary): void {
    if (r.method !== 'Izipay') {
      this.load();
      return;
    }
    this.busy.set(true);
    this.api.izipayStatus(r.order.publicId).subscribe({
      next: (e) => {
        this.busy.set(false);
        this.toast.show(this.izipayStatusText(e.status), e.registeredPayment ? 'ok' : 'info');
        this.load();
      },
      error: (error: unknown) => this.end('').error(error),
    });
  }

  /** Espera la notificación de Izipay hasta ~30 s; si no llega, la orden queda "en proceso" para consultarla luego. */
  private async waitConfirmation(orderId: string): Promise<void> {
    for (let attempt = 0; attempt < 10; attempt++) {
      await new Promise((ready) => setTimeout(ready, 3000));
      const e = await firstValueFrom(this.api.izipayStatus(orderId)).catch(() => null);
      if (e?.registeredPayment || e?.status === 'in-review' || e?.status === 'closed-without-payment') {
        this.toast.show(this.izipayStatusText(e.status), e.registeredPayment ? 'ok' : 'info');
        return;
      }
    }
    this.toast.show(tx('extra.paymentBeingConfirmedWeWill'), 'info');
  }

  private izipayStatusText(status: string): string {
    switch (status) {
      case 'payment-recorded':
        return tx('subscriptions.paymentConfirmedPlanActivatedFew');
      case 'in-review':
        return tx('subscriptions.weReceivedPaymentAreReviewing');
      case 'closed-without-payment':
        return tx('subscriptions.paymentWasNotMade');
      default:
        return tx('subscriptions.paymentStillBeingConfirmedDo');
    }
  }

  private end(message: string): { next: () => void; error: (error: unknown) => void } {
    return {
      next: () => {
        this.busy.set(false);
        if (message) {
          this.toast.show(message, 'ok');
        }
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toast.show(errorMessage(error, tx('subscriptions.weCouldNotCompleteOperation')), 'err');
        this.load();
      },
    };
  }
}
