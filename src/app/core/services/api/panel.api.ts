import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { PanelEmpresa, ReporteVentas, ResumenEmpresaPanel } from '../../models/panel.model';

/** Lecturas del panel, la vista multiempresa y los reportes de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class PanelApi {
  private readonly http = inject(HttpClient);

  /** Obtiene los indicadores de la empresa activa. */
  obtenerEmpresa(): Observable<PanelEmpresa> {
    return this.http.get<PanelEmpresa>(API.panel.base);
  }

  /** Obtiene el resumen de todas las empresas disponibles para la cuenta. */
  obtenerMultiempresa(): Observable<ResumenEmpresaPanel[]> {
    return this.http.get<ResumenEmpresaPanel[]>(API.panel.multiempresa);
  }

  /** Consulta las ventas de la empresa activa dentro de un rango. */
  obtenerVentas(
    desde: string,
    hasta: string,
    filtros: FiltrosReporte = {},
  ): Observable<ReporteVentas> {
    return this.http.get<ReporteVentas>(API.panel.ventas, {
      params: { desde, hasta, ...sinVacios(filtros) },
    });
  }

  /** Descarga la exportación de ventas del rango solicitado. */
  exportarVentas(
    desde: string,
    hasta: string,
    filtros: FiltrosReporte = {},
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(API.panel.exportarVentas, {
      params: { desde, hasta, ...sinVacios(filtros) },
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** Exportación mensual de ventas para revisar o cargar en SIRE (CSV). `desde`/`hasta`: primer y último día del mes. */
  exportarSire(desde: string, hasta: string): Observable<HttpResponse<Blob>> {
    return this.http.get(API.panel.exportarSire, {
      params: { desde, hasta },
      responseType: 'blob',
      observe: 'response',
    });
  }
}

/** Filtros opcionales del reporte de ventas (vacío: todos). */
export interface FiltrosReporte {
  tipoDocumento?: string;
  estado?: string;
}

function sinVacios(filtros: FiltrosReporte): Record<string, string> {
  return Object.fromEntries(Object.entries(filtros).filter(([, valor]) => !!valor)) as Record<
    string,
    string
  >;
}
