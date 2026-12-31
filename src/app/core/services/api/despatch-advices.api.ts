import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { Page } from '../../models/customer.model';
import {
  DespatchAdviceData,
  DespatchAdviceFilter,
  DespatchAdviceDetail,
  DespatchAdviceSummary,
} from '../../models/despatch-advice.model';

/**
 * Guías de Remisión Electrónicas de la empresa activa (`api/despatch-advices`). Contrato en
 * `InvoiceSystemPE-API/docs/GUIAS-REMISION.md`.
 */
@Injectable({ providedIn: 'root' })
export class DespatchAdvicesApi {
  private readonly http = inject(HttpClient);

  /** Registra la guía (queda sin enviar). */
  create(data: DespatchAdviceData): Observable<DespatchAdviceDetail> {
    return this.http.post<DespatchAdviceDetail>(API.despatchAdvices, data);
  }

  search(filter: DespatchAdviceFilter): Observable<Page<DespatchAdviceSummary>> {
    const params: Record<string, string | number> = {
      page: filter.page,
      size: filter.size,
    };
    for (const field of ['type', 'status', 'from', 'until'] as const) {
      if (filter[field]) {
        params[field] = filter[field];
      }
    }
    if (filter.search.trim()) {
      params['search'] = filter.search.trim();
    }
    return this.http.get<Page<DespatchAdviceSummary>>(API.despatchAdvices, { params });
  }

  get(publicId: string): Observable<DespatchAdviceDetail> {
    return this.http.get<DespatchAdviceDetail>(`${API.despatchAdvices}/${publicId}`);
  }

  /** Firma y envía a SUNAT; si ya tiene ticket, consulta su respuesta. */
  send(publicId: string): Observable<DespatchAdviceDetail> {
    return this.http.post<DespatchAdviceDetail>(`${API.despatchAdvices}/${publicId}/send`, null);
  }

  /** XML firmado o CDR de SUNAT. El nombre del archivo llega en las cabeceras. */
  download(publicId: string, file: 'xml' | 'cdr'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.despatchAdvices}/${publicId}/${file}`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  downloadPdf(publicId: string, format: 'A4' | 'Ticket'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.despatchAdvices}/${publicId}/pdf`, {
      params: { format },
      responseType: 'blob',
      observe: 'response',
    });
  }
}
