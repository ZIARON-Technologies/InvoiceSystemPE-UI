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

/** Estado de una cuenta cliente según su suscripción. */
export type EstadoCuentaPlataforma =
  'SinSuscripcion' | 'Prueba' | 'Activa' | 'Vencida' | 'Cancelada' | 'Suspendida' | 'Desconocida';

/** Indicadores del panel de plataforma (importes de períodos aplicados, no ingresos conciliados). */
/** Indicadores de un mes calendario de Perú. */
export interface TendenciaMensualPlataforma {
  anio: number;
  mes: number;
  cuentasNuevas: number;
  primerasContrataciones: number;
  vencidasSinRenovar: number;
  periodosAplicados: number;
  /** Importe de los períodos que empezaron en el mes (no conciliado). */
  importePeriodos: number;
  /** Pagos verificados con la pasarela, menos lo devuelto. */
  cobradoPasarela: number;
}

export interface ResumenPlataforma {
  consultadoEl: string;
  cuentasActivas: number;
  enPrueba: number;
  planesActivos: number;
  vencidas: number;
  canceladas: number;
  suspendidas: number;
  sinSuscripcion: number;
  vouchersPendientes: number;
  intentosSinAplicar: number;
  intentosAmbiguos: number;
  periodosAplicadosMes: number;
  importePeriodosAplicadosMes: number;
}

/** Cuenta cliente en el listado de plataforma. */
export interface CuentaPlataforma {
  idPublico: string;
  nombre: string;
  correoContacto: string | null;
  estado: EstadoCuentaPlataforma;
  codigoPlan: string | null;
  nombrePlan: string | null;
  venceEl: string | null;
  vouchersPendientes: number;
}

/** Período contratado de una cuenta. */
export interface PeriodoCuenta {
  codigoPlan: string;
  nombrePlan: string;
  ciclo: string;
  importe: number;
  moneda: string;
  inicio: string;
  fin: string;
  bloqueadoPorPago: boolean;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
}

/** Pago verificado de una cuenta (sin referencias del proveedor). */
export interface PagoCuenta {
  pagoId: string;
  ordenId: string;
  medio: MedioIntentoPago;
  importe: number;
  moneda: string;
  verificadoEl: string;
  periodoAplicado: boolean;
  centimosDevueltos: number;
  disputaDetectada: boolean;
  reversionDetectada: boolean;
  revisionRequerida: boolean;
}

/** Pago con devolución, disputa o reversión pendiente de revisión. */
export interface IncidenciaPlataforma {
  pagoId: string;
  cuentaId: string;
  cuenta: string;
  importe: number;
  moneda: string;
  centimosDevueltos: number;
  disputa: boolean;
  reversion: boolean;
  verificadoEl: string;
}

/** Voucher ya aprobado o rechazado. */
export interface VoucherResuelto extends VoucherPendiente {
  aprobado: boolean;
  resueltoEl: string | null;
  motivo: string | null;
}

/** Permiso de plataforma vigente de una persona. */
export interface PermisoPlataformaAsignado {
  codigo: string;
  expiraEl: string | null;
}

/** Persona con sus permisos de plataforma vigentes. */
export interface UsuarioPermisosPlataforma {
  usuarioId: string;
  nombre: string;
  correo: string;
  activo: boolean;
  mfaHabilitado: boolean;
  permisos: PermisoPlataformaAsignado[];
}

/** Asignación o retiro de un permiso de plataforma. */
export interface CambioPermisoPlataforma {
  codigo: string;
  activo: boolean;
  /** Vencimiento UTC; null si no vence. */
  expiraEl: string | null;
  motivo: string;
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

  resumen(): Observable<ResumenPlataforma> {
    return this.http.get<ResumenPlataforma>(API.plataforma.panel);
  }

  /** Indicadores de los últimos meses (incluido el actual), del más antiguo al más reciente. */
  tendencias(meses = 12): Observable<TendenciaMensualPlataforma[]> {
    return this.http.get<TendenciaMensualPlataforma[]>(`${API.plataforma.panel}/tendencias`, {
      params: { meses },
    });
  }

  cuentas(filtros: {
    texto: string;
    estado: EstadoCuentaPlataforma | '';
    vencenEnDias: number | null;
    numeroPagina: number;
    tamano: number;
  }): Observable<Pagina<CuentaPlataforma>> {
    return this.http.get<Pagina<CuentaPlataforma>>(`${API.plataforma.panel}/cuentas`, {
      params: parametros(filtros),
    });
  }

  periodosCuenta(
    cuentaId: string,
    numeroPagina = 1,
    tamano = 20,
  ): Observable<Pagina<PeriodoCuenta>> {
    return this.http.get<Pagina<PeriodoCuenta>>(
      `${API.plataforma.panel}/cuentas/${cuentaId}/periodos`,
      { params: parametros({ numeroPagina, tamano }) },
    );
  }

  pagosCuenta(cuentaId: string, numeroPagina = 1, tamano = 20): Observable<Pagina<PagoCuenta>> {
    return this.http.get<Pagina<PagoCuenta>>(`${API.plataforma.panel}/cuentas/${cuentaId}/pagos`, {
      params: parametros({ numeroPagina, tamano }),
    });
  }

  incidencias(numeroPagina = 1, tamano = 20): Observable<Pagina<IncidenciaPlataforma>> {
    return this.http.get<Pagina<IncidenciaPlataforma>>(`${API.plataforma.panel}/incidencias-pago`, {
      params: parametros({ numeroPagina, tamano }),
    });
  }

  /** Levanta el bloqueo de los períodos vigentes de una cuenta cuyas incidencias ya se revisaron. */
  rehabilitarPeriodos(cuentaId: string, motivo: string): Observable<number> {
    return this.http.post<number>(`${API.plataforma.panel}/cuentas/${cuentaId}/rehabilitar`, {
      motivo,
    });
  }

  /** Personas con permisos de plataforma vigentes. */
  asignacionesPlataforma(): Observable<UsuarioPermisosPlataforma[]> {
    return this.http.get<UsuarioPermisosPlataforma[]>(`${API.plataforma.permisos}/asignaciones`);
  }

  /** Busca a una persona por su correo exacto (va en el cuerpo, no en la URL). */
  buscarUsuarioPlataforma(correo: string): Observable<UsuarioPermisosPlataforma> {
    return this.http.post<UsuarioPermisosPlataforma>(`${API.plataforma.permisos}/usuarios/buscar`, {
      correo,
    });
  }

  /** Asigna o retira un permiso de plataforma a otra persona; queda auditado con su motivo. */
  cambiarPermisoPlataforma(
    usuarioId: string,
    cambio: CambioPermisoPlataforma,
  ): Observable<unknown> {
    return this.http.post(`${API.plataforma.permisos}/usuarios/${usuarioId}`, cambio);
  }

  /** Registra la revisión de una incidencia; no levanta el bloqueo del período. */
  revisarIncidencia(pagoId: string, motivo: string): Observable<unknown> {
    return this.http.post(`${API.plataforma.panel}/incidencias-pago/${pagoId}/revisar`, { motivo });
  }

  vouchersResueltos(
    aprobado: boolean | null,
    numeroPagina = 1,
    tamano = 20,
  ): Observable<Pagina<VoucherResuelto>> {
    return this.http.get<Pagina<VoucherResuelto>>(`${API.plataforma.vouchers}/resueltos`, {
      params: parametros({ aprobado, numeroPagina, tamano }),
    });
  }
}

/** Parámetros de consulta sin valores vacíos (null, undefined o texto en blanco). */
function parametros(valores: object): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(valores)) {
    const texto = valor === null || valor === undefined ? '' : String(valor).trim();
    if (texto) {
      params = params.set(clave, texto);
    }
  }
  return params;
}
