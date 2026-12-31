import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import type { PropuestaPersonalizada, SolicitudPersonalizada } from './plataforma-comercial.api';

/** Ciclos de facturación (mismos nombres que la API). */
export type CicloFacturacion = 'Mensual' | 'Anual';

/** Estados de un intento de pago (`EstadoIntentoPago` de la API). */
export type EstadoIntentoPago =
  | 'Preparando'
  | 'Preparado'
  | 'ResultadoDesconocido'
  | 'Reservado'
  | 'CerradoSinPago'
  | 'RequiereAutenticacion';

/** Medios de un intento (`MedioIntentoPago` de la API). */
export type MedioIntentoPago = 'Orden' | 'CargoTokenizado' | 'CargoRecurrente' | 'Izipay';

/** Configuración local de medios de pago. No confirma conectividad ni contrato con el proveedor. */
export interface DisponibilidadPagos {
  checkoutPruebaConfigurado: boolean;
  cargoPruebaConfigurado: boolean;
  transferenciaConfigurada: boolean;
  izipayPruebaConfigurado: boolean;
  /** Única señal para ofrecer el desafío 3DS; tener cargos disponibles no implica 3DS. */
  autenticacion3DSConfigurada: boolean;
}

/** Importe que calcula la API para un plan y ciclo. */
export interface CotizacionPlan {
  codigoPlan: string;
  nombrePlan: string;
  ciclo: CicloFacturacion;
  importeReferencial: number;
  consultadoEl: string;
  esReferencial: boolean;
}

/** Cotización con cupón. */
export interface CotizacionCupon {
  codigoPlan: string;
  nombrePlan: string;
  ciclo: CicloFacturacion;
  codigoCupon: string;
  porcentaje: number;
  precioPeriodo: number;
  descuento: number;
  total: number;
  inicioReferencial: string;
  finReferencial: string;
  finCoberturaReferencial: string;
  esReferencial: boolean;
}

/** Cotización de un cambio de plan (inmediato o al finalizar). */
export interface CotizacionCambio {
  codigoPlan: string;
  nombrePlan: string;
  ciclo: CicloFacturacion;
  alFinalizar: boolean;
  consultadoEl: string;
  inicioPropuesto: string;
  finPropuesto: string;
  precioPeriodo: number;
  creditoNoConsumido: number;
  costoProporcional: number;
  importeReferencial: number;
  descuentoPromocional: number;
}

/** Orden de contratación tal como la devuelve la API. */
export interface OrdenContratacion {
  idPublico: string;
  codigoPlan: string;
  nombrePlan: string;
  ciclo: CicloFacturacion;
  importe: number;
  creadoEl: string;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  cambioAlFinalizar: boolean | null;
  inicioPropuesto: string | null;
  finPropuesto: string | null;
  creditoPropuesto: number | null;
  costoPropuesto: number | null;
  cotizacionVenceEl: string | null;
  precioPeriodoPropuesto: number | null;
  descuentoPromocional: number | null;
  /** La orden proviene de una propuesta de plan a medida. */
  dePropuesta: boolean;
}

/** Cálculo informativo de la mejora inmediata a una propuesta aceptada (no reserva ni cobra). */
export interface CotizacionPropuestaInmediata {
  propuestaId: string;
  consultadoEl: string;
  finPeriodo: string;
  precioCiclo: number;
  creditoNoConsumido: number;
  costoProporcional: number;
  importeReferencial: number;
}

/** Condiciones del cupón reservado para una orden. */
export interface CondicionesCupon {
  codigo: string;
  porcentaje: number;
  precioBase: number;
  descuento: number;
  duracionDias: number | null;
  duracionMeses: number | null;
  reservaVenceEl: string | null;
}

/** Orden creada con cupón. */
export interface OrdenCupon {
  orden: OrdenContratacion;
  codigoCupon: string;
  precioBase: number;
  descuento: number;
  reservaVenceEl: string | null;
  porcentaje: number;
  duracionDias: number | null;
  duracionMeses: number | null;
}

/** Voucher de transferencia enviado por el titular. */
export interface Voucher {
  idPublico: string;
  pendienteRevision: boolean;
  enviadoEl: string;
  aprobado: boolean | null;
  resueltoEl: string | null;
  motivoResolucion: string | null;
  destinoId: string | null;
  destinoActivo: boolean | null;
}

/** Incidencia de un pago (devolución, disputa o reversión) que requiere revisión. */
export interface IncidenciaPago {
  revisionRequerida: boolean;
  importeDevuelto: number;
  disputaDetectada: boolean;
  reversionDetectada: boolean;
}

/** Resumen de una orden con su pago, período, cupón y voucher. */
export interface OrdenResumen {
  orden: OrdenContratacion;
  estadoCheckout: EstadoIntentoPago | null;
  medio: MedioIntentoPago | null;
  expiraEl: string | null;
  pagoVerificado: boolean;
  pendienteAplicacion: boolean;
  inicio: string | null;
  fin: string | null;
  cupon: CondicionesCupon | null;
  estadoCupon: 'Reservada' | 'Aplicada' | 'Liberada' | null;
  voucher: Voucher | null;
  incidenciaPago: IncidenciaPago | null;
}

/** Sesión de pago de Izipay: token de un solo uso y datos públicos del formulario. No acredita ningún pago. */
export interface SesionIzipay {
  token: string;
  transaccion: string;
  numeroOrden: string;
  expiraEl: string;
  codigoComercio: string;
  importe: number;
  moneda: string;
  claveRsa: string | null;
  urlNotificacion: string | null;
}

/** Estado del pago con Izipay según la API (solo la notificación firmada de Izipay registra el pago). */
export interface EstadoIzipay {
  estado:
    | 'preparando'
    | 'preparado'
    | 'resultado-desconocido'
    | 'cerrado-sin-pago'
    | 'pago-registrado'
    | 'en-revision';
  transaccion: string;
  numeroOrden: string;
  sesionExpiraEl: string;
  pagoRegistrado: boolean;
  revisionRequerida: boolean;
}

/** Página con total. */
export interface Pagina<T> {
  items: T[];
  total: number;
  numeroPagina: number;
  tamano: number;
}

/** Cuenta bancaria de destino para transferencias. */
export interface CuentaDestino {
  idPublico: string;
  codigoEntidad: string;
  entidad: string;
  titular: string;
  moneda: string;
  numeroCuenta: string;
  cci: string | null;
}

/** Datos para pagar por transferencia. */
export interface InformacionTransferencia {
  configurada: boolean;
  maxBytesVoucher: number;
  cuentas: CuentaDestino[];
}

/** Condiciones aceptadas por el titular (las mismas que devuelve la orden). */
export interface CondicionesOrden {
  codigoPlan: string;
  ciclo: CicloFacturacion;
  importe: number;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  cupon?: CondicionesCupon | null;
}

/** Condiciones de una orden, para aceptarlas tal como las calculó la API. */
export function condicionesDe(
  orden: OrdenContratacion,
  cupon?: CondicionesCupon | null,
): CondicionesOrden {
  return {
    codigoPlan: orden.codigoPlan,
    ciclo: orden.ciclo,
    importe: orden.importe,
    maxEmpresas: orden.maxEmpresas,
    maxUsuarios: orden.maxUsuarios,
    maxComprobantesMes: orden.maxComprobantesMes,
    permiteApi: orden.permiteApi,
    cupon: cupon ?? null,
  };
}

/**
 * Contratación del titular: cotizaciones, órdenes, medios de pago y transferencias. Los importes los calcula siempre la
 * API; ninguna respuesta del navegador acredita un pago.
 */
@Injectable({ providedIn: 'root' })
export class ContratacionApi {
  private readonly http = inject(HttpClient);

  mediosPago(): Observable<DisponibilidadPagos> {
    return this.http.get<DisponibilidadPagos>(API.planMediosPago);
  }

  transferencia(): Observable<InformacionTransferencia> {
    return this.http.get<InformacionTransferencia>(API.planTransferencia);
  }

  cotizar(codigoPlan: string, ciclo: CicloFacturacion): Observable<CotizacionPlan> {
    return this.http.post<CotizacionPlan>(API.planCotizacion, { codigoPlan, ciclo });
  }

  cotizarCupon(
    codigoPlan: string,
    ciclo: CicloFacturacion,
    codigoCupon: string,
  ): Observable<CotizacionCupon> {
    return this.http.post<CotizacionCupon>(API.planCotizacionCupon, {
      codigoPlan,
      ciclo,
      codigoCupon,
    });
  }

  cotizarCambio(
    codigoPlan: string,
    ciclo: CicloFacturacion,
    alFinalizar: boolean,
  ): Observable<CotizacionCambio> {
    return this.http.post<CotizacionCambio>(API.planCotizacionCambio, {
      codigoPlan,
      ciclo,
      alFinalizar,
    });
  }

  /** La clave de idempotencia se conserva para el mismo intento: repetirla devuelve la misma orden. */
  crearOrden(
    codigoPlan: string,
    ciclo: CicloFacturacion,
    importeEsperado: number,
    claveIdempotencia: string,
  ): Observable<OrdenContratacion> {
    return this.http.post<OrdenContratacion>(API.planOrdenes, {
      codigoPlan,
      ciclo,
      importeEsperado,
      claveIdempotencia,
    });
  }

  crearOrdenCupon(
    codigoPlan: string,
    ciclo: CicloFacturacion,
    codigoCupon: string,
    precioEsperado: number,
    descuentoEsperado: number,
    claveIdempotencia: string,
  ): Observable<OrdenCupon> {
    return this.http.post<OrdenCupon>(`${API.planOrdenes}/cupon`, {
      codigoPlan,
      ciclo,
      codigoCupon,
      precioEsperado,
      descuentoEsperado,
      claveIdempotencia,
    });
  }

  crearOrdenCambio(
    codigoPlan: string,
    ciclo: CicloFacturacion,
    alFinalizar: boolean,
    importeEsperado: number,
    claveIdempotencia: string,
  ): Observable<OrdenContratacion> {
    return this.http.post<OrdenContratacion>(`${API.planOrdenes}/cambio`, {
      codigoPlan,
      ciclo,
      alFinalizar,
      importeEsperado,
      claveIdempotencia,
    });
  }

  aceptarCambio(orden: OrdenContratacion): Observable<OrdenContratacion> {
    return this.http.post<OrdenContratacion>(
      `${API.planOrdenes}/cambio/${orden.idPublico}/aceptar`,
      { acepta: true, condiciones: orden },
    );
  }

  aplicarCambioSinCobro(ordenId: string): Observable<unknown> {
    return this.http.post(`${API.planOrdenes}/cambio/${ordenId}/aplicar-sin-cobro`, {});
  }

  aplicarCuponSinCobro(ordenId: string, condiciones: CondicionesOrden): Observable<unknown> {
    return this.http.post(`${API.planOrdenes}/cupon/${ordenId}/aplicar-sin-cobro`, {
      telefono: null,
      aceptaCondiciones: true,
      condiciones,
    });
  }

  liberarCupon(ordenId: string): Observable<unknown> {
    return this.http.post(`${API.planOrdenes}/cupon/${ordenId}/liberar`, {});
  }

  listarOrdenes(numeroPagina = 1, tamano = 20): Observable<Pagina<OrdenResumen>> {
    const params = new HttpParams().set('numeroPagina', numeroPagina).set('tamano', tamano);
    return this.http.get<Pagina<OrdenResumen>>(API.planOrdenes, { params });
  }

  /** Envía la evidencia de la transferencia. Subirla no activa el plan: la verifica un operador. */
  enviarVoucher(
    ordenId: string,
    archivo: File,
    destinoId: string,
    condiciones: CondicionesOrden,
  ): Observable<Voucher> {
    const datos = new FormData();
    datos.append('archivo', archivo);
    datos.append('aceptaCondiciones', 'true');
    datos.append('destinoId', destinoId);
    datos.append('condicionesJson', JSON.stringify(condiciones));
    return this.http.post<Voucher>(`${API.planOrdenes}/${ordenId}/voucher`, datos);
  }

  /** Solicitudes de plan a medida de la cuenta (la más reciente primero). */
  solicitudesPersonalizadas(): Observable<SolicitudPersonalizada[]> {
    return this.http.get<SolicitudPersonalizada[]>(API.planPersonalizado);
  }

  solicitarPersonalizado(datos: {
    empresas: number;
    usuarios: number;
    comprobantesMensuales: number;
    requiereApi: boolean;
    detalle: string | null;
    claveIdempotencia: string;
  }): Observable<SolicitudPersonalizada> {
    return this.http.post<SolicitudPersonalizada>(API.planPersonalizado, datos);
  }

  retirarPersonalizado(solicitudId: string): Observable<unknown> {
    return this.http.post(`${API.planPersonalizado}/${solicitudId}/retirar`, {});
  }

  /** Propuesta vigente de una solicitud; 404 si aún no hay. */
  propuestaPersonalizada(solicitudId: string): Observable<PropuestaPersonalizada> {
    return this.http.get<PropuestaPersonalizada>(
      `${API.planPersonalizado}/${solicitudId}/propuesta`,
    );
  }

  aceptarPropuesta(propuestaId: string): Observable<PropuestaPersonalizada> {
    return this.http.post<PropuestaPersonalizada>(
      `${API.planPersonalizado}/propuestas/${propuestaId}/aceptar`,
      { acepta: true },
    );
  }

  /** Crea la orden de una propuesta aceptada; se paga como cualquier otra orden. */
  crearOrdenPropuesta(
    propuestaId: string,
    claveIdempotencia: string,
  ): Observable<OrdenContratacion> {
    return this.http.post<OrdenContratacion>(
      `${API.planPersonalizado}/propuestas/${propuestaId}/ordenes`,
      { claveIdempotencia },
    );
  }

  /** Calcula cuánto costaría pasar ahora a una propuesta aceptada, descontando lo no usado del plan actual. */
  cotizarPropuestaInmediata(solicitudId: string): Observable<CotizacionPropuestaInmediata> {
    return this.http.get<CotizacionPropuestaInmediata>(
      `${API.planPersonalizado}/${solicitudId}/cotizacion-inmediata`,
    );
  }

  /** Crea la orden de mejora inmediata con el cálculo que el titular confirmó; la API lo vuelve a validar. */
  crearOrdenPropuestaInmediata(
    cotizacion: CotizacionPropuestaInmediata,
    claveIdempotencia: string,
  ): Observable<OrdenContratacion> {
    return this.http.post<OrdenContratacion>(
      `${API.planPersonalizado}/propuestas/ordenes-inmediatas`,
      { claveIdempotencia, acepta: true, cotizacion },
    );
  }

  /** Aplica sin cobro la orden de una propuesta de importe cero. */
  aplicarPropuestaSinCobro(ordenId: string): Observable<unknown> {
    return this.http.post(`${API.planPersonalizado}/ordenes/${ordenId}/aplicar-gratis`, {
      acepta: true,
    });
  }

  /** Prepara el formulario de Izipay para una orden propia (una sola vez por orden; pide confirmar identidad). */
  sesionIzipay(ordenId: string, condiciones: CondicionesOrden): Observable<SesionIzipay> {
    return this.http.post<SesionIzipay>(`${API.planOrdenes}/${ordenId}/izipay/sesion`, {
      aceptaCondiciones: true,
      condiciones,
    });
  }

  /** Estado del pago con Izipay de una orden propia. */
  estadoIzipay(ordenId: string): Observable<EstadoIzipay> {
    return this.http.get<EstadoIzipay>(`${API.planOrdenes}/${ordenId}/izipay`);
  }
}
