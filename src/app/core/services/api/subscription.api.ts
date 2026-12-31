import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Consumo y capacidades del plan aplicado a la empresa activa. */
export interface PlanStatus {
  code: string;
  name: string;
  status: 'Test' | 'Active' | 'Expired' | 'Canceled' | 'Suspended';
  testEnd: string | null;
  endDate: string | null;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  usedCompanies: number;
  usedUsers: number;
  usedMonthDocuments: number;
  /** Ciclo del período pagado vigente; nulo sin período pagado. */
  cycle: 'Monthly' | 'Annual' | null;
  /** El período vigente proviene de un plan a medida. */
  custom: boolean;
}

/** Plan disponible para comparar en la pantalla comercial. */
export interface AvailablePlan {
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  recommended: boolean;
  maxCompanies: number | null;
  maxUsers: number | null;
  maxMonthlyDocuments: number | null;
  allowsApi: boolean;
  benefits: string[];
}

/** Consulta el plan activo y el catálogo comercial. */
@Injectable({ providedIn: 'root' })
export class SubscriptionApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el plan y los consumos de la cuenta dueña de la empresa activa. */
  get(): Observable<PlanStatus> {
    return this.http.get<PlanStatus>(API.plan);
  }

  /** Lista los planes que el usuario puede comparar. */
  listPlans(): Observable<AvailablePlan[]> {
    return this.http.get<AvailablePlan[]>(API.catalogPlans);
  }
}
