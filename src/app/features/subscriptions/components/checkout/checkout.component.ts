import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  BillingCycle,
  CheckoutApi,
  ChangeQuote,
  CouponQuote,
  PlanQuote,
} from '../../../../core/services/api/checkout.api';
import { PlanStatus, AvailablePlan } from '../../../../core/services/api/subscription.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { idempotencyNewPassword } from '../../../../core/utils/passwords';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Resultado de la cotización, según el tipo de contratación. */
type Quote =
  | { type: 'plan'; data: PlanQuote }
  | { type: 'coupon'; data: CouponQuote }
  | { type: 'change'; data: ChangeQuote };

/**
 * Contratar o cambiar de plan. El importe lo calcula la API (cotización) y la orden se crea con una clave de
 * idempotencia que se conserva mientras no cambien plan, ciclo, cupón o modalidad: si se corta la conexión y se vuelve a
 * pulsar, la API devuelve la misma orden. Crear la orden no cobra nada.
 */
@Component({
  selector: 'app-checkout',
  imports: [DatePipe, DecimalPipe, FormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [(isOpen)]="isOpen"
      [title]="
        isRenewal() ? 'Renovar tu plan' : isChange() ? 'Cambiar de plan' : 'Contratar un plan'
      "
      [subtitle]="
        isRenewal()
          ? 'El nuevo período empieza cuando termine el actual: no pierdes días. Todavía no se cobra nada.'
          : 'Calculamos el importe y creamos la orden. Todavía no se cobra nada.'
      "
      width="md"
    >
      <div class="flex flex-col gap-4">
        <div class="ui-field">
          <label class="ui-label" for="contratacion-plan">Plan</label>
          <select
            id="contratacion-plan"
            class="ui-select"
            [ngModel]="code()"
            (ngModelChange)="change(() => code.set($event), true)"
          >
            @for (p of purchasablePlans(); track p.code) {
              <option [value]="p.code">{{ p.name }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <span class="ui-label">Ciclo de pago</span>
          <div class="flex flex-wrap gap-4">
            <label class="ui-check"
              ><input
                type="radio"
                name="contratacion-ciclo"
                [checked]="cycle() === 'Monthly'"
                (change)="change(() => cycle.set('Monthly'), true)"
              />Mensual</label
            >
            <label class="ui-check"
              ><input
                type="radio"
                name="contratacion-ciclo"
                [checked]="cycle() === 'Annual'"
                (change)="change(() => cycle.set('Annual'), true)"
              />Anual</label
            >
          </div>
        </div>
        @if (isRenewal()) {
          <p class="m-0 text-sm text-muted">
            Es tu plan actual: se renueva al terminar tu período. Si prefieres otro plan, elígelo
            arriba.
          </p>
        } @else if (isChange()) {
          <div class="ui-field">
            <span class="ui-label">¿Cuándo aplicar el cambio?</span>
            <div class="flex flex-col gap-2">
              <label class="ui-check"
                ><input
                  type="radio"
                  name="contratacion-momento"
                  [checked]="!onFinish()"
                  (change)="change(() => onFinish.set(false), true)"
                />Ahora (se descuenta lo no usado de tu plan actual)</label
              >
              <label class="ui-check"
                ><input
                  type="radio"
                  name="contratacion-momento"
                  [checked]="onFinish()"
                  (change)="change(() => onFinish.set(true), true)"
                />Cuando termine tu período actual</label
              >
            </div>
          </div>
        } @else {
          <div class="ui-field">
            <label class="ui-label" for="contratacion-cupon">Cupón (opcional)</label>
            <input
              id="contratacion-cupon"
              class="ui-input"
              autocomplete="off"
              maxlength="40"
              [ngModel]="coupon()"
              (ngModelChange)="change(() => coupon.set($event))"
            />
          </div>
        }

        @if (error(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
          </div>
        }

        @if (quote(); as c) {
          <div class="rounded-lg border border-line bg-surface-2 p-4 text-sm" aria-live="polite">
            @switch (c.type) {
              @case ('plan') {
                <p class="m-0">
                  {{ c.data.planName }} · {{ c.data.cycle === 'Annual' ? 'annual' : 'mensual' }}
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.data.referentialAmount | number: '1.2-2' }}
                </p>
              }
              @case ('coupon') {
                <p class="m-0">
                  {{ c.data.planName }} con el cupón {{ c.data.couponCode }} ({{
                    c.data.percentage | number: '1.0-2'
                  }}%)
                </p>
                <p class="m-0 mt-1 text-muted">
                  Precio S/ {{ c.data.periodPrice | number: '1.2-2' }} · Descuento S/
                  {{ c.data.discount | number: '1.2-2' }}
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.data.total | number: '1.2-2' }}
                </p>
              }
              @case ('change') {
                <p class="m-0">
                  {{ isRenewal() ? 'Renovación de ' : '' }}{{ c.data.planName }} · del
                  {{ c.data.proposedStart | date: 'dd/MM/yyyy' }} al
                  {{ c.data.proposedEnd | date: 'dd/MM/yyyy' }}
                </p>
                <p class="m-0 mt-1 text-muted">
                  Precio del período S/ {{ c.data.periodPrice | number: '1.2-2' }}
                  @if (c.data.consumedNotCredit > 0) {
                    · Crédito de tu plan actual S/
                    {{ c.data.consumedNotCredit | number: '1.2-2' }}
                  }
                  @if (c.data.promoDiscount > 0) {
                    · Descuento S/ {{ c.data.promoDiscount | number: '1.2-2' }}
                  }
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.data.referentialAmount | number: '1.2-2' }}
                </p>
              }
            }
            <p class="m-0 mt-2 text-xs text-dim">
              Importe calculado ahora; la orden lo confirma al crearse.
            </p>
          </div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="isOpen.set(false)">
          Cancelar
        </button>
        @if (quote()) {
          <button
            class="ui-btn ui-btn-primary"
            type="button"
            [disabled]="busy()"
            (click)="createOrder()"
          >
            <app-icon name="file-check-2" [size]="16" />Crear orden
          </button>
        } @else {
          <button
            class="ui-btn ui-btn-primary"
            type="button"
            [disabled]="busy() || !code()"
            (click)="requestQuote()"
          >
            <app-icon name="banknote" [size]="16" />{{
              coupon().trim() ? 'Aplicar cupón' : 'Calcular importe'
            }}
          </button>
        }
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutComponent {
  private readonly api = inject(CheckoutApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly isOpen = model(false);
  readonly plans = input<AvailablePlan[]>([]);
  readonly status = input<PlanStatus | null>(null);
  /** Plan elegido en la tarjeta, si se abrió desde ella. */
  readonly initialPlan = input<string | null>(null);
  readonly createdOrder = output<void>();

  protected readonly code = signal('');
  protected readonly cycle = signal<BillingCycle>('Monthly');
  protected readonly onFinish = signal(false);
  protected readonly coupon = signal('');
  protected readonly quote = signal<Quote | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  private password = idempotencyNewPassword();

  /** Con un plan pagado vigente, la contratación es un cambio de plan. */
  protected readonly isChange = computed(() => this.status()?.status === 'Active');
  /** Con el mismo plan vigente, el cambio es una renovación: siempre empieza al terminar el período actual. */
  protected readonly isRenewal = computed(
    () =>
      this.isChange() && !this.status()?.custom && this.code() === this.status()?.code,
  );
  /** Los planes gratuitos no se contratan con una orden. */
  protected readonly purchasablePlans = computed(() =>
    this.plans().filter((p) => p.monthlyPrice > 0 || p.annualPrice > 0),
  );

  /** Se llama al abrir con el plan y el ciclo elegidos en la página; el importe se calcula solo. */
  prepare(code: string | null, cycle: BillingCycle = 'Monthly'): void {
    this.code.set(code ?? this.purchasablePlans()[0]?.code ?? '');
    this.cycle.set(cycle);
    this.onFinish.set(false);
    this.coupon.set('');
    this.restart();
    if (this.code()) {
      this.requestQuote();
    }
  }

  /** Cualquier cambio en los datos invalida la cotización y la clave de la orden. */
  protected change(action: () => void, recalculate = false): void {
    action();
    this.restart();
    // Plan, ciclo y modalidad se cotizan solos; el cupón espera a "Aplicar cupón".
    if (recalculate && this.code()) {
      this.requestQuote();
    }
  }

  protected requestQuote(): void {
    const code = this.code();
    const cycle = this.cycle();
    const coupon = this.coupon().trim();
    this.busy.set(true);
    this.error.set(null);
    const end = {
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'No pudimos calcular el importe.'));
        this.busy.set(false);
      },
    };
    if (this.isChange()) {
      this.api.quoteChange(code, cycle, this.isRenewal() || this.onFinish()).subscribe({
        next: (data) => this.quoted({ type: 'change', data }),
        ...end,
      });
    } else if (coupon) {
      this.api.quoteCoupon(code, cycle, coupon).subscribe({
        next: (data) => this.quoted({ type: 'coupon', data }),
        ...end,
      });
    } else {
      this.api.requestQuote(code, cycle).subscribe({
        next: (data) => this.quoted({ type: 'plan', data }),
        ...end,
      });
    }
  }

  protected async createOrder(): Promise<void> {
    const c = this.quote();
    if (!c) {
      return;
    }
    const amount = c.type === 'coupon' ? c.data.total : c.data.referentialAmount;
    const confirmed = await this.confirm.ask({
      title: '¿Crear la orden?',
      message: `Plan ${c.data.planName}, ${c.data.cycle === 'Annual' ? 'anual' : 'mensual'}, por S/ ${amount.toFixed(2)}. Después eliges cómo pagar; crear la orden no cobra nada.`,
      accept: 'Sí, crear la orden',
    });
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const ready = {
      next: () => {
        this.busy.set(false);
        this.toast.show('Orden creada. Elige cómo pagarla en "Tus órdenes".', 'ok');
        this.isOpen.set(false);
        this.createdOrder.emit();
      },
      // La clave se conserva: reintentar devuelve la misma orden si la API alcanzó a crearla.
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'No pudimos crear la orden. Inténtalo de nuevo.'));
        this.busy.set(false);
      },
    };
    if (c.type === 'change') {
      this.api
        .createChangeOrder(
          c.data.planCode,
          c.data.cycle,
          c.data.onFinish,
          c.data.referentialAmount,
          this.password,
        )
        .subscribe(ready);
    } else if (c.type === 'coupon') {
      this.api
        .createCouponOrder(
          c.data.planCode,
          c.data.cycle,
          c.data.couponCode,
          c.data.periodPrice,
          c.data.discount,
          this.password,
        )
        .subscribe(ready);
    } else {
      this.api
        .createOrder(c.data.planCode, c.data.cycle, c.data.referentialAmount, this.password)
        .subscribe(ready);
    }
  }

  private quoted(quote: Quote): void {
    this.quote.set(quote);
    this.busy.set(false);
  }

  private restart(): void {
    this.quote.set(null);
    this.error.set(null);
    this.password = idempotencyNewPassword();
  }
}
