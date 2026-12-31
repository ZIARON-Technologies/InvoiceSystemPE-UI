import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { Pagina } from '../../models/cliente.model';
import {
  AnticipoDisponible,
  ComprobanteDetalle,
  ComprobanteCompartidoPublico,
  ComprobanteResumen,
  DatosEmision,
  EnlaceCompartidoComprobante,
  FiltroComprobantes,
  ItemFrecuente,
  SolicitudAnulacion,
  UltimaVentaCliente,
} from '../../models/comprobante.model';

/** Facturas y boletas de la empresa activa: emitir, listar, ver, reenviar y descargar. */
@Injectable({ providedIn: 'root' })
export class ComprobantesApi {
  private readonly http = inject(HttpClient);

  /** Emite y envía a SUNAT. Puede tardar unos segundos: espera la respuesta de SUNAT. */
  emitir(datos: DatosEmision): Observable<ComprobanteDetalle> {
    return this.http.post<ComprobanteDetalle>(API.comprobantes, datos);
  }

  /** Facturas de anticipo aceptadas del cliente, en la moneda indicada, que todavía no se descontaron. */
  anticiposDisponibles(
    clienteNumeroDocumento: string,
    moneda: string,
  ): Observable<AnticipoDisponible[]> {
    return this.http.get<AnticipoDisponible[]>(`${API.comprobantes}/anticipos`, {
      params: { clienteNumeroDocumento, moneda },
    });
  }

  /** Última factura o boleta emitida al cliente (null si nunca se le vendió). */
  ultimaVenta(clienteNumeroDocumento: string): Observable<UltimaVentaCliente | null> {
    return this.http.get<UltimaVentaCliente | null>(`${API.comprobantes}/ultima-venta`, {
      params: { clienteNumeroDocumento },
    });
  }

  /** Lo que más se vendió en los últimos 90 días en la moneda indicada, con su último precio. */
  itemsFrecuentes(moneda: string): Observable<ItemFrecuente[]> {
    return this.http.get<ItemFrecuente[]>(`${API.comprobantes}/items-frecuentes`, {
      params: { moneda },
    });
  }

  buscar(filtro: FiltroComprobantes): Observable<Pagina<ComprobanteResumen>> {
    const params: Record<string, string | number> = {
      pagina: filtro.pagina,
      tamano: filtro.tamano,
    };
    for (const clave of [
      'tipoDocumento',
      'estado',
      'desde',
      'hasta',
      'buscar',
      'situacion',
    ] as const) {
      const valor = filtro[clave].trim();
      if (valor) {
        params[clave] = valor;
      }
    }
    return this.http.get<Pagina<ComprobanteResumen>>(API.comprobantes, { params });
  }

  obtener(idPublico: string): Observable<ComprobanteDetalle> {
    return this.http.get<ComprobanteDetalle>(`${API.comprobantes}/${idPublico}`);
  }

  /**
   * Envía al cliente el comprobante aceptado por SUNAT (PDF y XML adjuntos). Sin `correo`, usa el del cliente.
   * Devuelve el correo al que se envió.
   */
  enviarPorCorreo(idPublico: string, correo: string | null): Observable<string> {
    return this.http
      .post<{ destino: string }>(`${API.comprobantes}/${idPublico}/enviar-correo`, { correo })
      .pipe(map((r) => r.destino));
  }

  /** Crea un enlace temporal, revocable y listo para compartir por WhatsApp. */
  crearEnlaceCompartido(idPublico: string): Observable<EnlaceCompartidoComprobante> {
    return this.http.post<EnlaceCompartidoComprobante>(
      `${API.comprobantes}/${idPublico}/enlaces-compartidos`,
      null,
    );
  }

  /** Revoca el enlace temporal para que deje de dar acceso al comprobante. */
  revocarEnlaceCompartido(idPublico: string, enlaceId: number): Observable<void> {
    return this.http.delete<void>(
      `${API.comprobantes}/${idPublico}/enlaces-compartidos/${enlaceId}`,
    );
  }

  /** Consulta pública: no necesita sesión ni transmite datos del usuario. */
  obtenerCompartido(token: string): Observable<ComprobanteCompartidoPublico> {
    return this.http.get<ComprobanteCompartidoPublico>(`${API.comprobantesPublicos}/${token}`);
  }

  /** PDF público, limitado por un token temporal válido. */
  descargarPdfCompartido(token: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.comprobantesPublicos}/${token}/pdf`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  reenviar(idPublico: string): Observable<ComprobanteDetalle> {
    return this.http.post<ComprobanteDetalle>(`${API.comprobantes}/${idPublico}/reenviar`, null);
  }

  anular(idPublico: string, solicitud: SolicitudAnulacion): Observable<unknown> {
    return this.http.post(`${API.comprobantes}/${idPublico}/anular`, solicitud);
  }

  /** XML firmado o constancia de SUNAT (CDR). La respuesta trae el nombre del archivo en sus cabeceras. */
  descargar(idPublico: string, archivo: 'xml' | 'cdr'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.comprobantes}/${idPublico}/${archivo}`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  descargarPdf(idPublico: string, formato: 'A4' | 'Ticket'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.comprobantes}/${idPublico}/pdf`, {
      params: { formato },
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** ZIP con los XML, CDR y PDF disponibles de un período (hasta 12 meses). */
  descargaMasiva(desde: string, hasta: string): Observable<HttpResponse<Blob>> {
    return this.http.get(API.descargasMasivas, {
      params: { desde, hasta },
      responseType: 'blob',
      observe: 'response',
    });
  }
}
