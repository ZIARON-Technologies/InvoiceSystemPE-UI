import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import type { CustomProposal, CustomRequest } from './commercial-platform.api';

/** Ciclos de facturación (mismos nombres que la API). */
export type BillingCycle = 'Monthly' | 'Annual';

/** Estados de un intento de pago (`EstadoIntentoPago` de la API). */
export type PaymentAttemptStatus =
  | 'Preparing'
  | 'Prepared'
  | 'UnknownResult'
  | 'Reserved'
  | 'ClosedWithoutPayment'
  | 'RequiresAuthentication';

/** Medios de un intento (`MedioIntentoPago` de la API). */
export type PaymentAttemptMethod = 'Order' | 'TokenizedCharge' | 'RecurringCharge' | 'Izipay';

/** Configuración local de medios de pago. No confirma conectividad ni contrato con el proveedor. */
export interface PaymentAvailability {
  configuredTestCheckout: boolean;
  configuredTestCharge: boolean;
  configuredTransfer: boolean;
  configuredTestIzipay: boolean;
  /** Única señal para ofrecer el desafío 3DS; tener cargos disponibles no implica 3DS. */
  threeDsAuthenticationConfigured: boolean;
}

/** Importe que calcula la API para un plan y ciclo. */
export interface PlanQuote {
  planCode: string;
  planName: string;
  cycle: BillingCycle;
  referentialAmount: number;
  queriedAt: string;
  isReferential: boolean;
}

/** Cotización con cupón. */
export interface CouponQuote {
  planCode: string;
  planName: string;
  cycle: BillingCycle;
  couponCode: string;
  percentage: number;
  periodPrice: number;
  discount: number;
  total: number;
  referentialStart: string;
  referentialEnd: string;
  referentialCoverageEnd: string;
  isReferential: boolean;
}

/** Cotización de un cambio de plan (inmediato o al finalizar). */
export interface ChangeQuote {
  planCode: string;
  planName: string;
  cycle: BillingCycle;
  onFinish: boolean;
  queriedAt: string;
  proposedStart: string;
  proposedEnd: string;
  periodPrice: number;
  consumedNotCredit: number;
  proportionalCost: number;
  referentialAmount: number;
  promoDiscount: number;
}

/** Orden de contratación tal como la devuelve la API. */
export interface SubscriptionOrder {
  publicId: string;
  planCode: string;
  planName: string;
  cycle: BillingCycle;
  amount: number;
  createdAt: string;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  changeOnFinish: boolean | null;
  proposedStart: string | null;
  proposedEnd: string | null;
  proposedCredit: number | null;
  proposedCost: number | null;
  quoteExpiresAt: string | null;
  proposedPeriodPrice: number | null;
  promoDiscount: number | null;
  /** La orden proviene de una propuesta de plan a medida. */
  proposalOf: boolean;
}

/** Cálculo informativo de la mejora inmediata a una propuesta aceptada (no reserva ni cobra). */
export interface ImmediateProposalQuote {
  proposalId: string;
  queriedAt: string;
  periodEnd: string;
  cyclePrice: number;
  consumedNotCredit: number;
  proportionalCost: number;
  referentialAmount: number;
}

/** Condiciones del cupón reservado para una orden. */
export interface CouponTerms {
  code: string;
  percentage: number;
  basePrice: number;
  discount: number;
  durationDays: number | null;
  durationMonths: number | null;
  reservationExpiresAt: string | null;
}

/** Orden creada con cupón. */
export interface CouponOrder {
  order: SubscriptionOrder;
  couponCode: string;
  basePrice: number;
  discount: number;
  reservationExpiresAt: string | null;
  percentage: number;
  durationDays: number | null;
  durationMonths: number | null;
}

/** Voucher de transferencia enviado por el titular. */
export interface Voucher {
  publicId: string;
  reviewPending: boolean;
  sentAt: string;
  approved: boolean | null;
  resolvedAt: string | null;
  resolutionReason: string | null;
  destinationId: string | null;
  activeDestination: boolean | null;
}

/** Incidencia de un pago (devolución, disputa o reversión) que requiere revisión. */
export interface PaymentIncident {
  requiredReview: boolean;
  returnedAmount: number;
  disputeDetected: boolean;
  reversalDetected: boolean;
}

/** Resumen de una orden con su pago, período, cupón y voucher. */
export interface OrderSummary {
  order: SubscriptionOrder;
  checkoutStatus: PaymentAttemptStatus | null;
  method: PaymentAttemptMethod | null;
  expiresAt: string | null;
  verifiedPayment: boolean;
  applicationPending: boolean;
  start: string | null;
  end: string | null;
  coupon: CouponTerms | null;
  couponStatus: 'Reserved' | 'Applied' | 'Released' | null;
  voucher: Voucher | null;
  paymentIncident: PaymentIncident | null;
}

/** Sesión de pago de Izipay: token de un solo uso y datos públicos del formulario. No acredita ningún pago. */
export interface IzipaySession {
  token: string;
  transaction: string;
  orderNumber: string;
  expiresAt: string;
  merchantCode: string;
  amount: number;
  currency: string;
  rsaKey: string | null;
  notificationUrl: string | null;
}

/** Estado del pago con Izipay según la API (solo la notificación firmada de Izipay registra el pago). */
export interface IzipayStatus {
  status:
    | 'preparing'
    | 'prepared'
    | 'unknown-result'
    | 'closed-without-payment'
    | 'payment-recorded'
    | 'in-review';
  transaction: string;
  orderNumber: string;
  sessionExpiresAt: string;
  registeredPayment: boolean;
  requiredReview: boolean;
}

/** Página con total. */
export interface Page<T> {
  items: T[];
  total: number;
  pageNumber: number;
  size: number;
}

/** Cuenta bancaria de destino para transferencias. */
export interface DestinationAccount {
  publicId: string;
  entityCode: string;
  entity: string;
  holder: string;
  currency: string;
  accountNumber: string;
  cci: string | null;
}

/** Datos para pagar por transferencia. */
export interface TransferInformation {
  configured: boolean;
  maxBytesVoucher: number;
  accounts: DestinationAccount[];
}

/** Condiciones aceptadas por el titular (las mismas que devuelve la orden). */
export interface OrderTerms {
  planCode: string;
  cycle: BillingCycle;
  amount: number;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  coupon?: CouponTerms | null;
}

/** Condiciones de una orden, para aceptarlas tal como las calculó la API. */
export function ofTerms(
  order: SubscriptionOrder,
  coupon?: CouponTerms | null,
): OrderTerms {
  return {
    planCode: order.planCode,
    cycle: order.cycle,
    amount: order.amount,
    maxCompanies: order.maxCompanies,
    maxUsers: order.maxUsers,
    maxMonthlyDocuments: order.maxMonthlyDocuments,
    allowsApi: order.allowsApi,
    coupon: coupon ?? null,
  };
}

/**
 * Contratación del titular: cotizaciones, órdenes, medios de pago y transferencias. Los importes los calcula siempre la
 * API; ninguna respuesta del navegador acredita un pago.
 */
@Injectable({ providedIn: 'root' })
export class CheckoutApi {
  private readonly http = inject(HttpClient);

  paymentMethods(): Observable<PaymentAvailability> {
    return this.http.get<PaymentAvailability>(API.paymentMethodsPlan);
  }

  transfer(): Observable<TransferInformation> {
    return this.http.get<TransferInformation>(API.transferPlan);
  }

  requestQuote(planCode: string, cycle: BillingCycle): Observable<PlanQuote> {
    return this.http.post<PlanQuote>(API.quotePlan, { planCode, cycle });
  }

  quoteCoupon(
    planCode: string,
    cycle: BillingCycle,
    couponCode: string,
  ): Observable<CouponQuote> {
    return this.http.post<CouponQuote>(API.couponQuotePlan, {
      planCode,
      cycle,
      couponCode,
    });
  }

  quoteChange(
    planCode: string,
    cycle: BillingCycle,
    onFinish: boolean,
  ): Observable<ChangeQuote> {
    return this.http.post<ChangeQuote>(API.changeQuotePlan, {
      planCode,
      cycle,
      onFinish,
    });
  }

  /** La clave de idempotencia se conserva para el mismo intento: repetirla devuelve la misma orden. */
  createOrder(
    planCode: string,
    cycle: BillingCycle,
    expectedAmount: number,
    idempotencyKey: string,
  ): Observable<SubscriptionOrder> {
    return this.http.post<SubscriptionOrder>(API.ordersPlan, {
      planCode,
      cycle,
      expectedAmount,
      idempotencyKey,
    });
  }

  createCouponOrder(
    planCode: string,
    cycle: BillingCycle,
    couponCode: string,
    expectedPrice: number,
    expectedDiscount: number,
    idempotencyKey: string,
  ): Observable<CouponOrder> {
    return this.http.post<CouponOrder>(`${API.ordersPlan}/coupon`, {
      planCode,
      cycle,
      couponCode,
      expectedPrice,
      expectedDiscount,
      idempotencyKey,
    });
  }

  createChangeOrder(
    planCode: string,
    cycle: BillingCycle,
    onFinish: boolean,
    expectedAmount: number,
    idempotencyKey: string,
  ): Observable<SubscriptionOrder> {
    return this.http.post<SubscriptionOrder>(`${API.ordersPlan}/change`, {
      planCode,
      cycle,
      onFinish,
      expectedAmount,
      idempotencyKey,
    });
  }

  acceptChange(order: SubscriptionOrder): Observable<SubscriptionOrder> {
    return this.http.post<SubscriptionOrder>(
      `${API.ordersPlan}/change/${order.publicId}/accept`,
      { accepts: true, terms: order },
    );
  }

  applyChangeWithoutCharge(orderId: string): Observable<unknown> {
    return this.http.post(`${API.ordersPlan}/change/${orderId}/apply-without-charge`, {});
  }

  applyCouponWithoutCharge(orderId: string, terms: OrderTerms): Observable<unknown> {
    return this.http.post(`${API.ordersPlan}/coupon/${orderId}/apply-without-charge`, {
      phone: null,
      acceptsTerms: true,
      terms,
    });
  }

  releaseCoupon(orderId: string): Observable<unknown> {
    return this.http.post(`${API.ordersPlan}/coupon/${orderId}/release`, {});
  }

  listOrders(pageNumber = 1, size = 20): Observable<Page<OrderSummary>> {
    const params = new HttpParams().set('pageNumber', pageNumber).set('size', size);
    return this.http.get<Page<OrderSummary>>(API.ordersPlan, { params });
  }

  /** Envía la evidencia de la transferencia. Subirla no activa el plan: la verifica un operador. */
  sendVoucher(
    orderId: string,
    file: File,
    destinationId: string,
    terms: OrderTerms,
  ): Observable<Voucher> {
    const data = new FormData();
    data.append('file', file);
    data.append('acceptsTerms', 'true');
    data.append('destinationId', destinationId);
    data.append('termsJson', JSON.stringify(terms));
    return this.http.post<Voucher>(`${API.ordersPlan}/${orderId}/voucher`, data);
  }

  /** Solicitudes de plan a medida de la cuenta (la más reciente primero). */
  customRequests(): Observable<CustomRequest[]> {
    return this.http.get<CustomRequest[]>(API.customPlan);
  }

  requestCustom(data: {
    companies: number;
    users: number;
    monthlyDocuments: number;
    requiresApi: boolean;
    detail: string | null;
    idempotencyKey: string;
  }): Observable<CustomRequest> {
    return this.http.post<CustomRequest>(API.customPlan, data);
  }

  withdrawCustom(requestId: string): Observable<unknown> {
    return this.http.post(`${API.customPlan}/${requestId}/withdraw`, {});
  }

  /** Propuesta vigente de una solicitud; 404 si aún no hay. */
  customProposal(requestId: string): Observable<CustomProposal> {
    return this.http.get<CustomProposal>(
      `${API.customPlan}/${requestId}/proposal`,
    );
  }

  acceptProposal(proposalId: string): Observable<CustomProposal> {
    return this.http.post<CustomProposal>(
      `${API.customPlan}/proposals/${proposalId}/accept`,
      { accepts: true },
    );
  }

  /** Crea la orden de una propuesta aceptada; se paga como cualquier otra orden. */
  createProposalOrder(
    proposalId: string,
    idempotencyKey: string,
  ): Observable<SubscriptionOrder> {
    return this.http.post<SubscriptionOrder>(
      `${API.customPlan}/proposals/${proposalId}/orders`,
      { idempotencyKey },
    );
  }

  /** Calcula cuánto costaría pasar ahora a una propuesta aceptada, descontando lo no usado del plan actual. */
  quoteImmediateProposal(requestId: string): Observable<ImmediateProposalQuote> {
    return this.http.get<ImmediateProposalQuote>(
      `${API.customPlan}/${requestId}/immediate-quote`,
    );
  }

  /** Crea la orden de mejora inmediata con el cálculo que el titular confirmó; la API lo vuelve a validar. */
  createImmediateProposalOrder(
    quote: ImmediateProposalQuote,
    idempotencyKey: string,
  ): Observable<SubscriptionOrder> {
    return this.http.post<SubscriptionOrder>(
      `${API.customPlan}/proposals/immediate-orders`,
      { idempotencyKey, accepts: true, quote },
    );
  }

  /** Aplica sin cobro la orden de una propuesta de importe cero. */
  applyProposalWithoutCharge(orderId: string): Observable<unknown> {
    return this.http.post(`${API.customPlan}/orders/${orderId}/apply-free`, {
      accepts: true,
    });
  }

  /** Prepara el formulario de Izipay para una orden propia (una sola vez por orden; pide confirmar identidad). */
  izipaySession(orderId: string, terms: OrderTerms): Observable<IzipaySession> {
    return this.http.post<IzipaySession>(`${API.ordersPlan}/${orderId}/izipay/session`, {
      acceptsTerms: true,
      terms,
    });
  }

  /** Estado del pago con Izipay de una orden propia. */
  izipayStatus(orderId: string): Observable<IzipayStatus> {
    return this.http.get<IzipayStatus>(`${API.ordersPlan}/${orderId}/izipay`);
  }
}
