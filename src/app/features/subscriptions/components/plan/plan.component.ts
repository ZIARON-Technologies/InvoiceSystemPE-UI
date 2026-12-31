import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  PlanStatus,
  AvailablePlan,
  SubscriptionApi,
} from '../../../../core/services/api/subscription.api';
import { errorMessage } from '../../../../core/utils/api-errors';
import {
  notifyRenewal,
  daysForExpire,
  dueDate,
  expirationText,
} from '../../../../core/utils/renewal';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { CheckoutComponent } from '../checkout/checkout.component';
import { OrdersComponent } from '../orders/orders.component';
import { CustomPlanComponent } from '../custom-plan/custom-plan.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Estado claro del plan vigente y del consumo de la cuenta. */
@Component({
  selector: 'app-plan',
  imports: [TxPipe, 
    DecimalPipe,
    IconComponent,
    CheckoutComponent,
    OrdersComponent,
    CustomPlanComponent,
  ],
  templateUrl: './plan.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanComponent {
  private readonly api = inject(SubscriptionApi);
  protected readonly plan = signal<PlanStatus | null>(null);
  protected readonly plans = signal<AvailablePlan[]>([]);
  protected readonly annualPeriod = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly checkoutOpen = signal(false);
  private readonly checkout = viewChild(CheckoutComponent);
  private readonly orders = viewChild(OrdersComponent);

  constructor() {
    this.api.get().subscribe({
      next: (plan) => {
        this.plan.set(plan);
        // De entrada queda marcado el plan actual; elegir otro mueve la selección.
        this.selected.set(plan.code);
      },
      error: (error) => this.error.set(errorMessage(error)),
    });
    this.api.listPlans().subscribe({ next: (plans) => this.plans.set(plans) });
  }

  /** Uso del plan para las barras: porcentaje y color (rojo al límite, ámbar desde 80%). */
  protected readonly use = computed(() => {
    const p = this.plan();
    if (!p) return [];
    const bar = (label: string, used: number, max: number | null) => {
      const percentage = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
      const tone = percentage >= 100 ? 'err' : percentage >= 80 ? 'warn' : 'primary';
      return { label, used, max, percentage, tone };
    };
    return [
      bar(tx('common.companies'), p.usedCompanies, p.maxCompanies),
      bar(tx('common.users'), p.usedUsers, p.maxUsers),
      bar(tx('subscriptions.documentsMonth'), p.usedMonthDocuments, p.maxMonthlyDocuments),
    ];
  });

  /** Días para el fin del período pagado (null si no aplica) y si corresponde el aviso de renovación. */
  protected readonly expirationDays = computed(() => daysForExpire(this.plan()));
  protected readonly renewalNotice = computed(() => notifyRenewal(this.expirationDays()));
  protected readonly expirationText = expirationText;
  protected readonly dueDate = dueDate;

  /** Un plan publicado y activo se renueva desde aquí; uno a medida, con una nueva propuesta. */
  protected readonly renewable = computed(() => {
    const plan = this.plan();
    return (
      plan?.status === 'Active' &&
      !plan.custom &&
      this.plans().some((p) => p.code === plan.code)
    );
  });

  /** Abre la renovación del plan actual con su mismo ciclo; el nuevo período empieza al terminar el actual. */
  protected renew(): void {
    const plan = this.plan();
    if (!plan) return;
    if (!this.renewable()) {
      document.getElementById('custom-plan')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    this.checkout()?.prepare(plan.code, plan.cycle ?? 'Monthly');
    this.checkoutOpen.set(true);
  }

  /** Plan marcado en la página (aún no se contrata nada). */
  protected readonly selected = signal<string | null>(null);
  protected readonly chosenPlan = computed(
    () => this.plans().find((p) => p.code === this.selected()) ?? null,
  );

  /** El plan con el que trabaja hoy la cuenta (en prueba o activo): se marca y no se vuelve a contratar. */
  protected isCurrent(item: AvailablePlan): boolean {
    const plan = this.plan();
    return (
      !!plan &&
      plan.code === item.code &&
      (plan.status === 'Active' || plan.status === 'Test')
    );
  }

  /** Se puede marcar el plan actual (vuelve a la selección inicial) o uno de pago. */
  protected selectable(item: AvailablePlan): boolean {
    return this.isCurrent(item) || this.purchasable(item);
  }

  /** Solo los planes de pago, distintos del actual, se pueden elegir. */
  protected purchasable(item: AvailablePlan): boolean {
    return (item.monthlyPrice > 0 || item.annualPrice > 0) && !this.isCurrent(item);
  }

  protected select(item: AvailablePlan): void {
    if (this.selectable(item)) {
      this.selected.set(item.code);
    }
  }

  protected irPlansA(): void {
    document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** El plan a medida sugirió un plan publicado: se marca y se abre su contratación. */
  protected chooseFromMeasure(code: string): void {
    this.selected.set(code);
    this.proceed();
  }

  /** Abre la contratación con el plan y el ciclo elegidos; el importe se calcula al abrir. */
  protected proceed(): void {
    const code = this.selected();
    if (!code) return;
    this.checkout()?.prepare(code, this.annualPeriod() ? 'Annual' : 'Monthly');
    this.checkoutOpen.set(true);
  }

  /** Tras crear una orden se actualiza la lista; el plan no cambia hasta que se confirme el pago. */
  protected createdOrder(): void {
    this.orders()?.load();
  }

  protected changePeriod(annual: boolean): void {
    this.annualPeriod.set(annual);
  }

  /** Traduce los identificadores internos sin mostrar etiquetas de ensayo al cliente. */
  protected planName(plan: Pick<PlanStatus | AvailablePlan, 'code' | 'name'>): string {
    return plan.code === 'PRUEBA' ? tx('subscriptions.starterPlan') : plan.name;
  }

  /** Estado visible, independiente de los nombres técnicos que devuelve la API. */
  protected planStatus(status: PlanStatus['status']): string {
    return status === 'Test' ? 'Habilitado' : status;
  }
}
