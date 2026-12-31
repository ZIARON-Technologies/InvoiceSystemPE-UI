import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { PaymentAttemptStatus, PaymentAttemptMethod, Page } from './checkout.api';

/** Página sin total (auditoría y eventos técnicos). */
export interface PageQuery<T> {
  items: T[];
  pageNumber: number;
  size: number;
  nextHas: boolean;
}

/** Registro de auditoría de toda la plataforma. */
export interface PlatformAuditRecord {
  date: string;
  action: string;
  result: 'success' | 'denied' | 'failed';
  entity: string | null;
  entityId: string | null;
  detail: string | null;
  ip: string | null;
  correlation: string | null;
  userEmail: string | null;
  rucCompany: string | null;
}

/** Evento técnico (errores, lentitud, fallos del Worker y del navegador). */
export interface TechnicalEvent {
  date: string;
  source: 'api' | 'worker' | 'navegador';
  type: string;
  path: string | null;
  method: string | null;
  code: number | null;
  durationMs: number | null;
  message: string | null;
  detail: string | null;
  correlation: string | null;
}

/** Filtros comunes de auditoría y eventos. Fechas en UTC (ISO). */
export interface PlatformFilters {
  action?: string | null;
  result?: string | null;
  source?: string | null;
  type?: string | null;
  correlation?: string | null;
  from?: string | null;
  until?: string | null;
  pageNumber: number;
  size: number;
}

/** Intento de pago sin período aplicado. */
export interface PendingAttempt {
  attemptId: string;
  orderId: string;
  accountId: string;
  account: string;
  method: PaymentAttemptMethod;
  status: PaymentAttemptStatus;
  amount: number;
  createdAt: string;
  expiresAt: string;
  hasReference: boolean;
}

/** Cuenta de destino del voucher. */
export interface VoucherDestination {
  publicId: string;
  entity: string;
  holder: string;
  currency: string;
  accountNumber: string;
  cci: string | null;
  active: boolean;
}

/** Voucher pendiente de revisión. */
export interface PendingVoucher {
  publicId: string;
  publicIdAccount: string;
  nameAccount: string;
  publicIdOrder: string;
  plan: string;
  cycle: string;
  amount: number;
  receivedAt: string;
  destination: VoucherDestination | null;
}

/** Resolución de un voucher: al aprobar se exigen los datos de la operación bancaria verificada. */
export interface VoucherResolution {
  approve: boolean;
  reason: string;
  bankEntity: string | null;
  bankReference: string | null;
  confirmedAmount: number | null;
}

/** Estado de una cuenta cliente según su suscripción. */
export type PlatformAccountStatus =
  'WithoutSubscription' | 'Test' | 'Active' | 'Expired' | 'Canceled' | 'Suspended' | 'Unknown';

/** Indicadores del panel de plataforma (importes de períodos aplicados, no ingresos conciliados). */
/** Indicadores de un mes calendario de Perú. */
export interface PlatformMonthlyTrend {
  year: number;
  month: number;
  newAccounts: number;
  firstSubscriptions: number;
  expiredWithoutRenew: number;
  appliedPeriods: number;
  /** Importe de los períodos que empezaron en el mes (no conciliado). */
  periodAmount: number;
  /** Pagos verificados con la pasarela, menos lo devuelto. */
  gatewayCharged: number;
}

export interface PlatformSummary {
  queriedAt: string;
  activeAccounts: number;
  inTest: number;
  activePlans: number;
  expired: number;
  canceled: number;
  suspended: number;
  withoutSubscription: number;
  pendingVouchers: number;
  attemptsWithoutApply: number;
  ambiguousAttempts: number;
  monthAppliedPeriods: number;
  monthAppliedPeriodAmount: number;
}

/** Cuenta cliente en el listado de plataforma. */
export interface PlatformAccount {
  publicId: string;
  name: string;
  contactEmail: string | null;
  status: PlatformAccountStatus;
  planCode: string | null;
  planName: string | null;
  expiresAt: string | null;
  pendingVouchers: number;
}

/** Período contratado de una cuenta. */
export interface AccountPeriod {
  planCode: string;
  planName: string;
  cycle: string;
  amount: number;
  currency: string;
  start: string;
  end: string;
  blockedByPayment: boolean;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
}

/** Pago verificado de una cuenta (sin referencias del proveedor). */
export interface AccountPayment {
  paymentId: string;
  orderId: string;
  method: PaymentAttemptMethod;
  amount: number;
  currency: string;
  verifiedAt: string;
  appliedPeriod: boolean;
  returnedCents: number;
  disputeDetected: boolean;
  reversalDetected: boolean;
  requiredReview: boolean;
}

/** Pago con devolución, disputa o reversión pendiente de revisión. */
export interface PlatformIncident {
  paymentId: string;
  accountId: string;
  account: string;
  amount: number;
  currency: string;
  returnedCents: number;
  dispute: boolean;
  reversion: boolean;
  verifiedAt: string;
}

/** Voucher ya aprobado o rechazado. */
export interface ResolvedVoucher extends PendingVoucher {
  approved: boolean;
  resolvedAt: string | null;
  reason: string | null;
}

/** Permiso de plataforma vigente de una persona. */
export interface AssignedPlatformPermission {
  code: string;
  expiresAt: string | null;
}

/** Persona con sus permisos de plataforma vigentes. */
export interface PlatformPermissionUser {
  userId: string;
  name: string;
  email: string;
  active: boolean;
  mfaEnabled: boolean;
  permissions: AssignedPlatformPermission[];
}

/** Asignación o retiro de un permiso de plataforma. */
export interface PlatformPermissionChange {
  code: string;
  active: boolean;
  /** Vencimiento UTC; null si no vence. */
  expiresAt: string | null;
  reason: string;
}

/**
 * Área de plataforma (personal interno). Cada endpoint exige su permiso de plataforma y una sesión confirmada con
 * verificación en dos pasos; la primera llamada abre la ventana de confirmación si hace falta.
 */
@Injectable({ providedIn: 'root' })
export class PlatformApi {
  private readonly http = inject(HttpClient);

  myPermissions(): Observable<string[]> {
    return this.http.get<string[]>(API.platform.myPermissions);
  }

  audit(filters: PlatformFilters): Observable<PageQuery<PlatformAuditRecord>> {
    return this.http.get<PageQuery<PlatformAuditRecord>>(API.platform.audit, {
      params: parameters(filters),
    });
  }

  technicalEvents(filters: PlatformFilters): Observable<PageQuery<TechnicalEvent>> {
    return this.http.get<PageQuery<TechnicalEvent>>(API.platform.technicalEvents, {
      params: parameters(filters),
    });
  }

  pendingAttempts(pageNumber = 1, size = 20): Observable<Page<PendingAttempt>> {
    const params = new HttpParams().set('pageNumber', pageNumber).set('size', size);
    return this.http.get<Page<PendingAttempt>>(API.platform.pendingAttempts, { params });
  }

  /** Concilia un intento con la referencia del proveedor (la API la consulta antes de registrar el pago). */
  reconcile(orderId: string, providerReference: string, reason: string): Observable<unknown> {
    return this.http.post(`${API.platform.orders}/${orderId}/reconcile`, {
      providerReference,
      reason,
    });
  }

  /** Cierra sin cobro un intento vencido; puede estar deshabilitado hasta definir el plazo de gracia. */
  closeAttempt(orderId: string, reason: string): Observable<boolean> {
    return this.http.post<boolean>(`${API.platform.orders}/${orderId}/close-attempt`, {
      reason,
      confirmsWithoutCharge: true,
    });
  }

  pendingVouchers(pageNumber = 1, size = 20): Observable<Page<PendingVoucher>> {
    const params = new HttpParams().set('pageNumber', pageNumber).set('size', size);
    return this.http.get<Page<PendingVoucher>>(API.platform.vouchers, { params });
  }

  voucherFile(id: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.platform.vouchers}/${id}/file`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  resolveVoucher(id: string, resolution: VoucherResolution): Observable<unknown> {
    return this.http.post(`${API.platform.vouchers}/${id}/resolve`, resolution);
  }

  summary(): Observable<PlatformSummary> {
    return this.http.get<PlatformSummary>(API.platform.panel);
  }

  /** Indicadores de los últimos meses (incluido el actual), del más antiguo al más reciente. */
  trends(months = 12): Observable<PlatformMonthlyTrend[]> {
    return this.http.get<PlatformMonthlyTrend[]>(`${API.platform.panel}/trends`, {
      params: { months },
    });
  }

  accounts(filters: {
    text: string;
    status: PlatformAccountStatus | '';
    expireInDays: number | null;
    pageNumber: number;
    size: number;
  }): Observable<Page<PlatformAccount>> {
    return this.http.get<Page<PlatformAccount>>(`${API.platform.panel}/accounts`, {
      params: parameters(filters),
    });
  }

  accountPeriods(
    accountId: string,
    pageNumber = 1,
    size = 20,
  ): Observable<Page<AccountPeriod>> {
    return this.http.get<Page<AccountPeriod>>(
      `${API.platform.panel}/accounts/${accountId}/periods`,
      { params: parameters({ pageNumber, size }) },
    );
  }

  accountPayments(accountId: string, pageNumber = 1, size = 20): Observable<Page<AccountPayment>> {
    return this.http.get<Page<AccountPayment>>(`${API.platform.panel}/accounts/${accountId}/payments`, {
      params: parameters({ pageNumber, size }),
    });
  }

  incidents(pageNumber = 1, size = 20): Observable<Page<PlatformIncident>> {
    return this.http.get<Page<PlatformIncident>>(`${API.platform.panel}/payment-incidents`, {
      params: parameters({ pageNumber, size }),
    });
  }

  /** Levanta el bloqueo de los períodos vigentes de una cuenta cuyas incidencias ya se revisaron. */
  reinstatePeriods(accountId: string, reason: string): Observable<number> {
    return this.http.post<number>(`${API.platform.panel}/accounts/${accountId}/reinstate`, {
      reason,
    });
  }

  /** Personas con permisos de plataforma vigentes. */
  platformAssignments(): Observable<PlatformPermissionUser[]> {
    return this.http.get<PlatformPermissionUser[]>(`${API.platform.permissions}/assignments`);
  }

  /** Busca a una persona por su correo exacto (va en el cuerpo, no en la URL). */
  searchPlatformUser(email: string): Observable<PlatformPermissionUser> {
    return this.http.post<PlatformPermissionUser>(`${API.platform.permissions}/users/search`, {
      email,
    });
  }

  /** Asigna o retira un permiso de plataforma a otra persona; queda auditado con su motivo. */
  changePlatformPermission(
    userId: string,
    change: PlatformPermissionChange,
  ): Observable<unknown> {
    return this.http.post(`${API.platform.permissions}/users/${userId}`, change);
  }

  /** Registra la revisión de una incidencia; no levanta el bloqueo del período. */
  reviewIncident(paymentId: string, reason: string): Observable<unknown> {
    return this.http.post(`${API.platform.panel}/payment-incidents/${paymentId}/review`, { reason });
  }

  resolvedVouchers(
    approved: boolean | null,
    pageNumber = 1,
    size = 20,
  ): Observable<Page<ResolvedVoucher>> {
    return this.http.get<Page<ResolvedVoucher>>(`${API.platform.vouchers}/resolved`, {
      params: parameters({ approved, pageNumber, size }),
    });
  }
}

/** Parámetros de consulta sin valores vacíos (null, undefined o texto en blanco). */
function parameters(values: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    const text = value === null || value === undefined ? '' : String(value).trim();
    if (text) {
      params = params.set(key, text);
    }
  }
  return params;
}
