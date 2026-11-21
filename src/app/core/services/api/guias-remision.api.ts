import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { Pagina } from '../../models/cliente.model';
import {
  DatosGuiaRemision,
  FiltroGuias,
  GuiaRemisionDetalle,
  GuiaRemisionResumen,
} from '../../models/guia-remision.model';

/**
 * Guías de Remisión Electrónicas de la empresa activa (`api/guias-remision`). Contrato en
 * `InvoiceSystemPE-API/docs/ETAPA-8-GRE-INTEGRACION.md`.
 */
@Injectable({ providedIn: 'root' })
export class GuiasRemisionApi {
  private readonly http = inject(HttpClient);

  /** Registra la guía (queda sin enviar). */
  crear(datos: DatosGuiaRemision): Observable<GuiaRemisionDetalle> {
    return this.http.post<GuiaRemisionDetalle>(API.guiasRemision, datos);
  }

  buscar(filtro: FiltroGuias): Observable<Pagina<GuiaRemisionResumen>> {
    const params: Record<string, string | number> = {
      pagina: filtro.pagina,
      tamano: filtro.tamano,
    };
    for (const campo of ['tipo', 'estado', 'desde', 'hasta'] as const) {
      if (filtro[campo]) {
        params[campo] = filtro[campo];
      }
    }
    if (filtro.buscar.trim()) {
      params['buscar'] = filtro.buscar.trim();
    }
    return this.http.get<Pagina<GuiaRemisionResumen>>(API.guiasRemision, { params });
  }

  obtener(idPublico: string): Observable<GuiaRemisionDetalle> {
    return this.http.get<GuiaRemisionDetalle>(`${API.guiasRemision}/${idPublico}`);
  }

  /** Firma y envía a SUNAT; si ya tiene ticket, consulta su respuesta. */
  enviar(idPublico: string): Observable<GuiaRemisionDetalle> {
    return this.http.post<GuiaRemisionDetalle>(`${API.guiasRemision}/${idPublico}/enviar`, null);
  }

  /** XML firmado o CDR de SUNAT. El nombre del archivo llega en las cabeceras. */
  descargar(idPublico: string, archivo: 'xml' | 'cdr'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.guiasRemision}/${idPublico}/${archivo}`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  descargarPdf(idPublico: string, formato: 'A4' | 'Ticket'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.guiasRemision}/${idPublico}/pdf`, {
      params: { formato },
      responseType: 'blob',
      observe: 'response',
    });
  }
}
