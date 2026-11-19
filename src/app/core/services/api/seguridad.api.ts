import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import {
  AccesoRestablecido,
  DatosNuevoAcceso,
  DatosPerfilAcceso,
  ModuloPermisos,
  PerfilAcceso,
  UsuarioAgregado,
  UsuarioEmpresa,
} from '../../models/seguridad.model';

/** Perfiles y usuarios de la empresa activa (requiere el permiso seguridad.administrar). */
@Injectable({ providedIn: 'root' })
export class SeguridadApi {
  private readonly http = inject(HttpClient);

  permisos(): Observable<ModuloPermisos[]> {
    return this.http.get<ModuloPermisos[]>(API.seguridad.permisos);
  }

  perfiles(): Observable<PerfilAcceso[]> {
    return this.http.get<PerfilAcceso[]>(API.seguridad.perfiles);
  }

  crearPerfil(datos: DatosPerfilAcceso): Observable<PerfilAcceso> {
    return this.http.post<PerfilAcceso>(API.seguridad.perfiles, datos);
  }

  actualizarPerfil(idPublico: string, datos: DatosPerfilAcceso): Observable<PerfilAcceso> {
    return this.http.put<PerfilAcceso>(`${API.seguridad.perfiles}/${idPublico}`, datos);
  }

  eliminarPerfil(idPublico: string): Observable<void> {
    return this.http.delete(`${API.seguridad.perfiles}/${idPublico}`).pipe(map(() => undefined));
  }

  usuarios(): Observable<UsuarioEmpresa[]> {
    return this.http.get<UsuarioEmpresa[]>(API.seguridad.usuarios);
  }

  agregarUsuario(datos: DatosNuevoAcceso): Observable<UsuarioAgregado> {
    return this.http.post<UsuarioAgregado>(API.seguridad.usuarios, datos);
  }

  actualizarAcceso(
    idPublico: string,
    datos: { perfilIdPublico: string; activo: boolean },
  ): Observable<UsuarioEmpresa> {
    return this.http.put<UsuarioEmpresa>(`${API.seguridad.usuarios}/${idPublico}`, datos);
  }

  /**
   * Para quien perdió su contraseña o su teléfono: contraseña temporal nueva, verificación en dos pasos apagada y
   * sesiones cerradas. Acción crítica: la API puede pedir confirmar la identidad (lo resuelve `authInterceptor`).
   */
  restablecerAcceso(idPublico: string): Observable<AccesoRestablecido> {
    return this.http.post<AccesoRestablecido>(
      `${API.seguridad.usuarios}/${idPublico}/restablecer-acceso`,
      null,
    );
  }

  /** Baja lógica: la persona deja de entrar a la empresa, pero su historial (comprobantes, auditoría) se conserva. */
  quitarAcceso(idPublico: string): Observable<void> {
    return this.http.delete(`${API.seguridad.usuarios}/${idPublico}`).pipe(map(() => undefined));
  }
}
