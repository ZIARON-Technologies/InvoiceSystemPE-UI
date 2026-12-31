import { SubscriptionOrder, OrderSummary } from '../../../../core/services/api/checkout.api';
import { OrdersComponent } from './orders.component';

/** Orden de importe cero, sin pago ni intento, con lo que cada caso cambie. */
const summary = (
  order: Partial<SubscriptionOrder>,
  extra: Partial<OrderSummary> = {},
): OrderSummary =>
  ({
    order: { amount: 0, changeOnFinish: null, proposalOf: false, ...order },
    checkoutStatus: null,
    verifiedPayment: false,
    coupon: null,
    couponStatus: null,
    ...extra,
  }) as OrderSummary;

const canApplyWithoutCharge = (r: OrderSummary): boolean =>
  (
    OrdersComponent.prototype as unknown as { canApplyWithoutCharge(r: OrderSummary): boolean }
  ).canApplyWithoutCharge(r);

describe('órdenes que se aplican sin cobro', () => {
  it('ofrece aplicar una propuesta a medida de importe cero', () => {
    expect(canApplyWithoutCharge(summary({ proposalOf: true }))).toBe(true);
  });

  it('ofrece aplicar un cambio cubierto por el crédito', () => {
    expect(canApplyWithoutCharge(summary({ changeOnFinish: false }))).toBe(true);
  });

  it('no lo ofrece si la orden cuesta algo, ya se pagó o tiene un intento abierto', () => {
    expect(canApplyWithoutCharge(summary({ proposalOf: true, amount: 10 }))).toBe(false);
    expect(canApplyWithoutCharge(summary({ proposalOf: true }, { verifiedPayment: true }))).toBe(
      false,
    );
    expect(
      canApplyWithoutCharge(summary({ proposalOf: true }, { checkoutStatus: 'Prepared' })),
    ).toBe(false);
  });

  it('no lo ofrece para una orden de catálogo sin cupón ni cambio', () => {
    expect(canApplyWithoutCharge(summary({}))).toBe(false);
  });
});
