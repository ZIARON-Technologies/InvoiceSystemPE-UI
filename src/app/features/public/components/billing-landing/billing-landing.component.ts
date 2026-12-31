import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AvailablePlan, SubscriptionApi } from '../../../../core/services/api/subscription.api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
/** Presentación pública del producto, separada del panel autenticado. */
@Component({
  selector: 'app-billing-landing',
  imports: [TxPipe, RouterLink, IconComponent, DecimalPipe],
  templateUrl: './billing-landing.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillingLandingComponent {
  private readonly subscriptions = inject(SubscriptionApi);

  /** Planes activos del catálogo público; si aún no carga, la landing sigue siendo utilizable. */
  protected readonly plans = signal<AvailablePlan[]>([]);

  constructor() {
    this.subscriptions.listPlans().subscribe({ next: (plans) => this.plans.set(plans) });
  }
}
