import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { CicloFacturacion } from './contratacion.api';

/** Plan del catálogo comercial. `version` se devuelve al editar para no pisar cambios de otro operador. */
export interface PlanComercial {
  codigo: string;
  nombre: string;
  descripcion: string;
  precioMensual: number;
  precioAnual: number;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  activo: boolean;
  version: string | null;
  beneficios: string[];
}

export interface CambiosPlan {
  nombre: string;
  descripcion: string;
  precioMensual: number;
  precioAnual: number;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  activo: boolean;
  versionEsperada: string | null;
}

/** Cupón porcentual. Las fechas van en UTC. */
export interface Cupon {
  idPublico: string;
  codigo: string;
  porcentaje: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  duracionDias: number | null;
  duracionMeses: number | null;
  maxUsos: number | null;
  codigoPlan: string | null;
  cuentaIdPublico: string | null;
  activo: boolean;
  creadoEl: string;
}

export interface NuevoCupon {
  codigo: string;
  porcentaje: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  duracionDias: number | null;
  duracionMeses: number | null;
  maxUsos: number | null;
  codigoPlan: string | null;
  cuentaIdPublico: string | null;
}

/** Cuenta bancaria donde los clientes transfieren. */
export interface DestinoTransferencia {
  idPublico: string;
  codigoEntidad: string;
  entidad: string;
  titular: string;
  moneda: string;
  numeroCuenta: string;
  cci: string | null;
  activo: boolean;
}

export interface NuevoDestino {
  codigoEntidad: string;
  titular: string;
  moneda: string;
  numeroCuenta: string;
  cci: string | null;
}

/** Banco o entidad del catálogo financiero (el código no cambia). */
export interface EntidadFinanciera {
  idPublico: string;
  codigo: string;
  nombre: string;
  activa: boolean;
}

/** Solicitud de plan a medida de una cuenta. */
export interface SolicitudPersonalizada {
  id: string;
  cursor: number;
  empresas: number;
  usuarios: number;
  comprobantesMensuales: number;
  requiereApi: boolean;
  detalle: string | null;
  solicitadoEl: string;
  retiradaEl: string | null;
  cerradaEl: string | null;
  motivoCierre: string | null;
}

/** Propuesta (versión) de un plan a medida. */
export interface PropuestaPersonalizada {
  id: string;
  version: number;
  codigoPlanBase: string;
  nombrePlanBase: string;
  precio: number;
  moneda: string;
  ciclo: CicloFacturacion;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantes: number | null;
  permiteApi: boolean;
  condiciones: string;
  venceEl: string;
  creadoEl: string;
  aceptadoEl: string | null;
  reemplazadaEl: string | null;
  precioRenovacion: number | null;
}

/** Solicitud vista por plataforma, con su propuesta vigente. */
export interface SolicitudPersonalizadaPlataforma {
  cuentaId: string;
  cuenta: string;
  solicitud: SolicitudPersonalizada;
  propuestaVigente: PropuestaPersonalizada | null;
  estado: string;
}

export interface NuevaPropuesta {
  precio: number;
  moneda: string;
  ciclo: CicloFacturacion;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantes: number | null;
  permiteApi: boolean;
  condiciones: string;
  venceEl: string;
  codigoPlanBase: string;
  precioRenovacion: number | null;
}

/**
 * Configuración comercial de plataforma: planes, cupones, destinos de transferencia, entidades financieras y planes a
 * medida. Consultar exige `plataforma.pagos.consultar`; cambiar, `plataforma.pagos.configurar` (con MFA).
 */
@Injectable({ providedIn: 'root' })
export class PlataformaComercialApi {
  private readonly http = inject(HttpClient);

  planes(): Observable<PlanComercial[]> {
    return this.http.get<PlanComercial[]>(API.plataforma.planes);
  }

  actualizarPlan(codigo: string, cambios: CambiosPlan): Observable<unknown> {
    return this.http.put(`${API.plataforma.planes}/${codigo}`, cambios);
  }

  actualizarBeneficios(
    codigo: string,
    beneficios: string[],
    versionEsperada: string | null,
  ): Observable<unknown> {
    return this.http.put(`${API.plataforma.planes}/${codigo}/beneficios`, {
      versionEsperada,
      beneficios,
    });
  }

  cupones(): Observable<Cupon[]> {
    return this.http.get<Cupon[]>(API.plataforma.cupones);
  }

  crearCupon(cupon: NuevoCupon): Observable<Cupon> {
    return this.http.post<Cupon>(API.plataforma.cupones, cupon);
  }

  desactivarCupon(id: string): Observable<unknown> {
    return this.http.post(`${API.plataforma.cupones}/${id}/desactivar`, {});
  }

  destinos(): Observable<DestinoTransferencia[]> {
    return this.http.get<DestinoTransferencia[]>(API.plataforma.destinos);
  }

  crearDestino(destino: NuevoDestino): Observable<DestinoTransferencia> {
    return this.http.post<DestinoTransferencia>(API.plataforma.destinos, destino);
  }

  desactivarDestino(id: string): Observable<unknown> {
    return this.http.post(`${API.plataforma.destinos}/${id}/desactivar`, {});
  }

  entidades(): Observable<EntidadFinanciera[]> {
    return this.http.get<EntidadFinanciera[]>(API.plataforma.entidades);
  }

  crearEntidad(codigo: string, nombre: string): Observable<EntidadFinanciera> {
    return this.http.post<EntidadFinanciera>(API.plataforma.entidades, { codigo, nombre });
  }

  actualizarEntidad(id: string, nombre: string, activa: boolean): Observable<unknown> {
    return this.http.put(`${API.plataforma.entidades}/${id}`, {
      nombre,
      activa,
    });
  }

  /** Solicitudes de plan a medida, de la más reciente a la más antigua (cursor `antesDe`). */
  personalizados(antesDe = 0, limite = 20): Observable<SolicitudPersonalizadaPlataforma[]> {
    const params = new HttpParams().set('antesDe', antesDe).set('limite', limite);
    return this.http.get<SolicitudPersonalizadaPlataforma[]>(API.plataforma.personalizados, {
      params,
    });
  }

  proponer(solicitudId: string, propuesta: NuevaPropuesta): Observable<PropuestaPersonalizada> {
    return this.http.post<PropuestaPersonalizada>(
      `${API.plataforma.personalizados}/${solicitudId}/propuesta`,
      propuesta,
    );
  }

  cerrarSolicitud(solicitudId: string, motivo: string): Observable<unknown> {
    return this.http.post(`${API.plataforma.personalizados}/${solicitudId}/cerrar`, { motivo });
  }
}
