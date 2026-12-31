import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { Page } from '../../models/customer.model';
import {
  AvailablePrepayment,
  DocumentDetail,
  PublicSharedDocument,
  DocumentSummary,
  IssuanceData,
  DocumentShareLinkDetail,
  DocumentFilter,
  FrequentItem,
  VoidingRequest,
  CustomerLastSale,
} from '../../models/document.model';

/** Facturas y boletas de la empresa activa: emitir, listar, ver, reenviar y descargar. */
@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly http = inject(HttpClient);

  /** Emite y envía a SUNAT. Puede tardar unos segundos: espera la respuesta de SUNAT. */
  issue(data: IssuanceData): Observable<DocumentDetail> {
    return this.http.post<DocumentDetail>(API.documents, data);
  }

  /** Facturas de anticipo aceptadas del cliente, en la moneda indicada, que todavía no se descontaron. */
  availablePrepayments(
    customerDocumentNumber: string,
    currency: string,
  ): Observable<AvailablePrepayment[]> {
    return this.http.get<AvailablePrepayment[]>(`${API.documents}/prepayments`, {
      params: { customerDocumentNumber, currency },
    });
  }

  /** Última factura o boleta emitida al cliente (null si nunca se le vendió). */
  lastSale(customerDocumentNumber: string): Observable<CustomerLastSale | null> {
    return this.http.get<CustomerLastSale | null>(`${API.documents}/last-sale`, {
      params: { customerDocumentNumber },
    });
  }

  /** Lo que más se vendió en los últimos 90 días en la moneda indicada, con su último precio. */
  frequentItems(currency: string): Observable<FrequentItem[]> {
    return this.http.get<FrequentItem[]>(`${API.documents}/frequent-items`, {
      params: { currency },
    });
  }

  search(filter: DocumentFilter): Observable<Page<DocumentSummary>> {
    const params: Record<string, string | number> = {
      page: filter.page,
      size: filter.size,
    };
    for (const key of [
      'documentType',
      'status',
      'from',
      'until',
      'search',
      'state',
    ] as const) {
      const value = filter[key].trim();
      if (value) {
        params[key] = value;
      }
    }
    return this.http.get<Page<DocumentSummary>>(API.documents, { params });
  }

  get(publicId: string): Observable<DocumentDetail> {
    return this.http.get<DocumentDetail>(`${API.documents}/${publicId}`);
  }

  /**
   * Envía al cliente el comprobante aceptado por SUNAT (PDF y XML adjuntos). Sin `correo`, usa el del cliente.
   * Devuelve el correo al que se envió.
   */
  sendByEmail(publicId: string, email: string | null): Observable<string> {
    return this.http
      .post<{ destination: string }>(`${API.documents}/${publicId}/send-email`, { email })
      .pipe(map((r) => r.destination));
  }

  /** Crea un enlace temporal, revocable y listo para compartir por WhatsApp. */
  createSharedLink(publicId: string): Observable<DocumentShareLinkDetail> {
    return this.http.post<DocumentShareLinkDetail>(
      `${API.documents}/${publicId}/shared-links`,
      null,
    );
  }

  /** Revoca el enlace temporal para que deje de dar acceso al comprobante. */
  revokeSharedLink(publicId: string, linkId: number): Observable<void> {
    return this.http.delete<void>(
      `${API.documents}/${publicId}/shared-links/${linkId}`,
    );
  }

  /** Consulta pública: no necesita sesión ni transmite datos del usuario. */
  getShared(token: string): Observable<PublicSharedDocument> {
    return this.http.get<PublicSharedDocument>(`${API.publicDocuments}/${token}`);
  }

  /** PDF público, limitado por un token temporal válido. */
  downloadSharedPdf(token: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.publicDocuments}/${token}/pdf`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  resend(publicId: string): Observable<DocumentDetail> {
    return this.http.post<DocumentDetail>(`${API.documents}/${publicId}/resend`, null);
  }

  voidDocument(publicId: string, request: VoidingRequest): Observable<unknown> {
    return this.http.post(`${API.documents}/${publicId}/void`, request);
  }

  /** XML firmado o constancia de SUNAT (CDR). La respuesta trae el nombre del archivo en sus cabeceras. */
  download(publicId: string, file: 'xml' | 'cdr'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.documents}/${publicId}/${file}`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  downloadPdf(publicId: string, format: 'A4' | 'Ticket'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.documents}/${publicId}/pdf`, {
      params: { format },
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** ZIP con los XML, CDR y PDF disponibles de un período (hasta 12 meses). */
  bulkDownload(from: string, until: string): Observable<HttpResponse<Blob>> {
    return this.http.get(API.bulkDownloads, {
      params: { from, until },
      responseType: 'blob',
      observe: 'response',
    });
  }
}
