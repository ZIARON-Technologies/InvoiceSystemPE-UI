import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { BillingCycle } from './checkout.api';

/** Plan del catálogo comercial. `version` se devuelve al editar para no pisar cambios de otro operador. */
export interface TradePlan {
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  active: boolean;
  version: string | null;
  benefits: string[];
}

export interface PlanChanges {
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  active: boolean;
  expectedVersion: string | null;
}

/** Cupón porcentual. Las fechas van en UTC. */
export interface Coupon {
  publicId: string;
  code: string;
  percentage: number;
  validFrom: string;
  validUntil: string | null;
  durationDays: number | null;
  durationMonths: number | null;
  maxUses: number | null;
  planCode: string | null;
  publicIdAccount: string | null;
  active: boolean;
  createdAt: string;
}

export interface NewCoupon {
  code: string;
  percentage: number;
  validFrom: string;
  validUntil: string | null;
  durationDays: number | null;
  durationMonths: number | null;
  maxUses: number | null;
  planCode: string | null;
  publicIdAccount: string | null;
}

/** Cuenta bancaria donde los clientes transfieren. */
export interface TransferDestination {
  publicId: string;
  entityCode: string;
  entity: string;
  holder: string;
  currency: string;
  accountNumber: string;
  cci: string | null;
  active: boolean;
}

export interface NewDestination {
  entityCode: string;
  holder: string;
  currency: string;
  accountNumber: string;
  cci: string | null;
}

/** Banco o entidad del catálogo financiero (el código no cambia). */
export interface FinancialInstitution {
  publicId: string;
  code: string;
  name: string;
  active: boolean;
}

/** Solicitud de plan a medida de una cuenta. */
export interface CustomRequest {
  id: string;
  cursor: number;
  companies: number;
  users: number;
  monthlyDocuments: number;
  requiresApi: boolean;
  detail: string | null;
  requestedAt: string;
  withdrawnAt: string | null;
  closedAt: string | null;
  closingReason: string | null;
}

/** Propuesta (versión) de un plan a medida. */
export interface CustomProposal {
  id: string;
  version: number;
  basePlanCode: string;
  basePlanName: string;
  price: number;
  currency: string;
  cycle: BillingCycle;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxDocuments: number | null;
  allowsApi: boolean;
  terms: string;
  expiresAt: string;
  createdAt: string;
  acceptedAt: string | null;
  replacedAt: string | null;
  renewalPrice: number | null;
}

/** Solicitud vista por plataforma, con su propuesta vigente. */
export interface PlatformCustomRequest {
  accountId: string;
  account: string;
  request: CustomRequest;
  currentProposal: CustomProposal | null;
  status: string;
}

export interface NewProposal {
  price: number;
  currency: string;
  cycle: BillingCycle;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxDocuments: number | null;
  allowsApi: boolean;
  terms: string;
  expiresAt: string;
  basePlanCode: string;
  renewalPrice: number | null;
}

/**
 * Configuración comercial de plataforma: planes, cupones, destinos de transferencia, entidades financieras y planes a
 * medida. Consultar exige `plataforma.pagos.consultar`; cambiar, `plataforma.pagos.configurar` (con MFA).
 */
@Injectable({ providedIn: 'root' })
export class TradePlatformApi {
  private readonly http = inject(HttpClient);

  plans(): Observable<TradePlan[]> {
    return this.http.get<TradePlan[]>(API.platform.plans);
  }

  updatePlan(code: string, changes: PlanChanges): Observable<unknown> {
    return this.http.put(`${API.platform.plans}/${code}`, changes);
  }

  updateBenefits(
    code: string,
    benefits: string[],
    expectedVersion: string | null,
  ): Observable<unknown> {
    return this.http.put(`${API.platform.plans}/${code}/benefits`, {
      expectedVersion,
      benefits,
    });
  }

  coupons(): Observable<Coupon[]> {
    return this.http.get<Coupon[]>(API.platform.coupons);
  }

  createCoupon(coupon: NewCoupon): Observable<Coupon> {
    return this.http.post<Coupon>(API.platform.coupons, coupon);
  }

  deactivateCoupon(id: string): Observable<unknown> {
    return this.http.post(`${API.platform.coupons}/${id}/deactivate`, {});
  }

  destinations(): Observable<TransferDestination[]> {
    return this.http.get<TransferDestination[]>(API.platform.destinations);
  }

  createDestination(destination: NewDestination): Observable<TransferDestination> {
    return this.http.post<TransferDestination>(API.platform.destinations, destination);
  }

  deactivateDestination(id: string): Observable<unknown> {
    return this.http.post(`${API.platform.destinations}/${id}/deactivate`, {});
  }

  entities(): Observable<FinancialInstitution[]> {
    return this.http.get<FinancialInstitution[]>(API.platform.entities);
  }

  createEntity(code: string, name: string): Observable<FinancialInstitution> {
    return this.http.post<FinancialInstitution>(API.platform.entities, { code, name });
  }

  updateEntity(id: string, name: string, active: boolean): Observable<unknown> {
    return this.http.put(`${API.platform.entities}/${id}`, {
      name,
      active,
    });
  }

  /** Solicitudes de plan a medida, de la más reciente a la más antigua (cursor `antesDe`). */
  customs(beforeOf = 0, limit = 20): Observable<PlatformCustomRequest[]> {
    const params = new HttpParams().set('beforeOf', beforeOf).set('limit', limit);
    return this.http.get<PlatformCustomRequest[]>(API.platform.customs, {
      params,
    });
  }

  propose(requestId: string, proposal: NewProposal): Observable<CustomProposal> {
    return this.http.post<CustomProposal>(
      `${API.platform.customs}/${requestId}/proposal`,
      proposal,
    );
  }

  closeRequest(requestId: string, reason: string): Observable<unknown> {
    return this.http.post(`${API.platform.customs}/${requestId}/close`, { reason });
  }
}
