import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { CompanyPanel, SaleReport, CompanyPanelSummary } from '../../models/panel.model';

/** Lecturas del panel, la vista multiempresa y los reportes de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class PanelApi {
  private readonly http = inject(HttpClient);

  /** Obtiene los indicadores de la empresa activa. */
  getCompany(): Observable<CompanyPanel> {
    return this.http.get<CompanyPanel>(API.panel.base);
  }

  /** Obtiene el resumen de todas las empresas disponibles para la cuenta. */
  getMulticompany(): Observable<CompanyPanelSummary[]> {
    return this.http.get<CompanyPanelSummary[]>(API.panel.multicompany);
  }

  /** Consulta las ventas de la empresa activa dentro de un rango. */
  getSales(
    from: string,
    until: string,
    filters: ReportFilters = {},
  ): Observable<SaleReport> {
    return this.http.get<SaleReport>(API.panel.sales, {
      params: { from, until, ...withoutEmpty(filters) },
    });
  }

  /** Descarga la exportación de ventas del rango solicitado. */
  exportSales(
    from: string,
    until: string,
    filters: ReportFilters = {},
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(API.panel.exportSales, {
      params: { from, until, ...withoutEmpty(filters) },
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** Exportación mensual de ventas para revisar o cargar en SIRE (CSV). `desde`/`hasta`: primer y último día del mes. */
  exportSire(from: string, until: string): Observable<HttpResponse<Blob>> {
    return this.http.get(API.panel.exportSire, {
      params: { from, until },
      responseType: 'blob',
      observe: 'response',
    });
  }
}

/** Filtros opcionales del reporte de ventas (vacío: todos). */
export interface ReportFilters {
  documentType?: string;
  status?: string;
}

function withoutEmpty(filters: ReportFilters): Record<string, string> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => !!value)) as Record<
    string,
    string
  >;
}
