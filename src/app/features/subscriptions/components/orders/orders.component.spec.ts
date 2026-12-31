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

describe('orders applied without charge', () => {
  it('offers applying a zero-amount custom proposal', () => {
    expect(canApplyWithoutCharge(summary({ proposalOf: true }))).toBe(true);
  });

  it('offers applying a change covered by the credit', () => {
    expect(canApplyWithoutCharge(summary({ changeOnFinish: false }))).toBe(true);
  });

  it('does not offer it if the order costs something, is paid or has an open attempt', () => {
    expect(canApplyWithoutCharge(summary({ proposalOf: true, amount: 10 }))).toBe(false);
    expect(canApplyWithoutCharge(summary({ proposalOf: true }, { verifiedPayment: true }))).toBe(
      false,
    );
    expect(
      canApplyWithoutCharge(summary({ proposalOf: true }, { checkoutStatus: 'Prepared' })),
    ).toBe(false);
  });

  it('does not offer it for a catalog order without coupon or change', () => {
    expect(canApplyWithoutCharge(summary({}))).toBe(false);
  });
});
