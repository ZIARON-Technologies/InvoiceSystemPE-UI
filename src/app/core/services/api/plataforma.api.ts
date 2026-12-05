import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { EstadoIntentoPago, MedioIntentoPago, Pagina } from './contratacion.api';

/** Página sin total (auditoría y eventos técnicos). */
export interface PaginaConsulta<T> {
  items: T[];
  numeroPagina: number;
  tamano: number;
  haySiguiente: boolean;
}

/** Registro de auditoría de toda la plataforma. */
export interface RegistroAuditoriaPlataforma {
  fecha: string;
  accion: string;
  resultado: 'exito' | 'denegado' | 'fallido';
  entidad: string | null;
  entidadId: string | null;
  detalle: string | null;
  ip: string | null;
  correlacion: string | null;
  usuarioCorreo: string | null;
  empresaRuc: string | null;
}

/** Evento técnico (errores, lentitud, fallos del Worker y del navegador). */
export interface EventoTecnico {
  fecha: string;
  origen: 'api' | 'worker' | 'navegador';
  tipo: string;
  ruta: string | null;
  metodo: string | null;
  codigo: number | null;
  duracionMs: number | null;
  mensaje: string | null;
  detalle: string | null;
  correlacion: string | null;
}

/** Filtros comunes de auditoría y eventos. Fechas en UTC (ISO). */
export interface FiltrosPlataforma {
  accion?: string | null;
  resultado?: string | null;
  origen?: string | null;
  tipo?: string | null;
  correlacion?: string | null;
  desde?: string | null;
  hasta?: string | null;
  numeroPagina: number;
  tamano: number;
}

/** Intento de pago sin período aplicado. */
export interface IntentoPendiente {
  intentoId: string;
  ordenId: string;
  cuentaId: string;
  cuenta: string;
  medio: MedioIntentoPago;
  estado: EstadoIntentoPago;
  importe: number;
  creadoEl: string;
  expiraEl: string;
  tieneReferencia: boolean;
}

/** Cuenta de destino del voucher. */
export interface DestinoVoucher {
  idPublico: string;
  entidad: string;
  titular: string;
  moneda: string;
  numeroCuenta: string;
  cci: string | null;
  activo: boolean;
}

/** Voucher pendiente de revisión. */
export interface VoucherPendiente {
  idPublico: string;
  cuentaIdPublico: string;
  cuentaNombre: string;
  ordenIdPublico: string;
  plan: string;
  ciclo: string;
  importe: number;
  recibidoEl: string;
  destino: DestinoVoucher | null;
}

/** Resolución de un voucher: al aprobar se exigen los datos de la operación bancaria verificada. */
export interface ResolucionVoucher {
  aprobar: boolean;
  motivo: string;
  entidadBancaria: string | null;
  referenciaBancaria: string | null;
  importeConfirmado: number | null;
}

/**
 * Área de plataforma (personal interno). Cada endpoint exige su permiso de plataforma y una sesión confirmada con
 * verificación en dos pasos; la primera llamada abre la ventana de confirmación si hace falta.
 */
@Injectable({ providedIn: 'root' })
export class PlataformaApi {
  private readonly http = inject(HttpClient);

  misPermisos(): Observable<string[]> {
    return this.http.get<string[]>(API.plataforma.misPermisos);
  }

  auditoria(filtros: FiltrosPlataforma): Observable<PaginaConsulta<RegistroAuditoriaPlataforma>> {
    return this.http.get<PaginaConsulta<RegistroAuditoriaPlataforma>>(API.plataforma.auditoria, {
      params: parametros(filtros),
    });
  }

  eventosTecnicos(filtros: FiltrosPlataforma): Observable<PaginaConsulta<EventoTecnico>> {
    return this.http.get<PaginaConsulta<EventoTecnico>>(API.plataforma.eventosTecnicos, {
      params: parametros(filtros),
    });
  }

  intentosPendientes(numeroPagina = 1, tamano = 20): Observable<Pagina<IntentoPendiente>> {
    const params = new HttpParams().set('numeroPagina', numeroPagina).set('tamano', tamano);
    return this.http.get<Pagina<IntentoPendiente>>(API.plataforma.intentosPendientes, { params });
  }

  /** Concilia un intento con la referencia del proveedor (la API la consulta antes de registrar el pago). */
  conciliar(ordenId: string, referenciaProveedor: string, motivo: string): Observable<unknown> {
    return this.http.post(`${API.plataforma.ordenes}/${ordenId}/conciliar`, {
      referenciaProveedor,
      motivo,
    });
  }

  /** Cierra sin cobro un intento vencido; puede estar deshabilitado hasta definir el plazo de gracia. */
  cerrarIntento(ordenId: string, motivo: string): Observable<boolean> {
    return this.http.post<boolean>(`${API.plataforma.ordenes}/${ordenId}/cerrar-intento`, {
      motivo,
      confirmaSinCobro: true,
    });
  }

  vouchersPendientes(numeroPagina = 1, tamano = 20): Observable<Pagina<VoucherPendiente>> {
    const params = new HttpParams().set('numeroPagina', numeroPagina).set('tamano', tamano);
    return this.http.get<Pagina<VoucherPendiente>>(API.plataforma.vouchers, { params });
  }

  archivoVoucher(id: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API.plataforma.vouchers}/${id}/archivo`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  resolverVoucher(id: string, resolucion: ResolucionVoucher): Observable<unknown> {
    return this.http.post(`${API.plataforma.vouchers}/${id}/resolver`, resolucion);
  }
}

/** Parámetros de consulta sin valores vacíos. */
function parametros(filtros: FiltrosPlataforma): HttpParams {
  let params = new HttpParams()
    .set('numeroPagina', filtros.numeroPagina)
    .set('tamano', filtros.tamano);
  for (const clave of [
    'accion',
    'resultado',
    'origen',
    'tipo',
    'correlacion',
    'desde',
    'hasta',
  ] as const) {
    const valor = filtros[clave]?.trim();
    if (valor) {
      params = params.set(clave, valor);
    }
  }
  return params;
}
