import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import {
  ConsultaRucEmpresa,
  DatosEmpresa,
  EmpresaDetalle,
  Ubigeo,
} from '../../models/empresa.model';
import { ResultadoEmpresas } from '../../models/sesion.model';

/** Empresas del usuario, registro de empresas y datos de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class EmpresasApi {
  private readonly http = inject(HttpClient);

  /**
   * Busca por RUC o razón social, sin distinguir tildes ni mayúsculas, las usadas más recientemente
   * primero. Con el texto vacío devuelve todas. Paginado: `top` por página, `pagina` desde 1.
   */
  buscar(texto: string, top: number, pagina = 1): Observable<ResultadoEmpresas> {
    const params: Record<string, string | number> = { top, pagina };
    if (texto.trim()) {
      params['buscar'] = texto.trim();
    }
    return this.http.get<ResultadoEmpresas>(API.empresas, { params });
  }

  /** Registra una empresa; quien la registra queda como su administrador. */
  registrar(datos: DatosEmpresa): Observable<EmpresaDetalle> {
    return this.http.post<EmpresaDetalle>(API.empresas, datos);
  }

  obtenerActual(): Observable<EmpresaDetalle> {
    return this.http.get<EmpresaDetalle>(API.empresaActual);
  }

  /** Quita el acceso de quien inició sesión a la empresa activa (baja lógica; la API pide reautenticación). */
  salirDeActual(): Observable<void> {
    return this.http.post<void>(API.empresaSalir, null);
  }

  /** Desactiva la empresa activa para todos, sin borrar su información (solo la persona dueña de la cuenta). */
  desactivarActual(): Observable<void> {
    return this.http.post<void>(API.empresaDesactivar, null);
  }

  consultarRuc(ruc: string): Observable<ConsultaRucEmpresa> {
    return this.http.get<ConsultaRucEmpresa>(API.empresaConsultarRuc, { params: { ruc } });
  }

  actualizarActual(datos: DatosEmpresa): Observable<EmpresaDetalle> {
    return this.http.put<EmpresaDetalle>(API.empresaActual, datos);
  }

  /** Logo de la empresa activa (PNG o JPG en Base64); `contenidoBase64` vacío si no tiene. */
  obtenerLogo(): Observable<LogoEmpresa> {
    return this.http.get<LogoEmpresa>(API.empresaLogo);
  }

  /** Guarda o reemplaza el logo (PNG o JPG de hasta 500 KB): sale en el PDF A4 y en el ticket. */
  guardarLogo(contenidoBase64: string): Observable<LogoEmpresa> {
    return this.http.put<LogoEmpresa>(API.empresaLogo, { contenidoBase64 });
  }

  quitarLogo(): Observable<boolean> {
    return this.http.delete<boolean>(API.empresaLogo);
  }

  /** Distritos por nombre ("miraflores") o por código de ubigeo. */
  buscarUbigeos(texto: string): Observable<Ubigeo[]> {
    return this.http.get<Ubigeo[]>(API.ubigeos, { params: { buscar: texto, maximo: 12 } });
  }
}

/** Logo de la empresa en Base64. */
export interface LogoEmpresa {
  contenidoBase64: string | null;
  tipoContenido?: string | null;
}
