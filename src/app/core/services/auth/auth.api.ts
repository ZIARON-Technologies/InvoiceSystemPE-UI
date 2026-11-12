import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { Credenciales, DatosRegistro, Sesion } from '../../models/sesion.model';

/**
 * Llamadas a la API de autenticación. El access token vive solo en memoria (AuthService); el refresh
 * token viaja en una cookie HttpOnly que el navegador envía solo a /api/auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  registrar(datos: DatosRegistro): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.registro, datos);
  }

  iniciarSesion(credenciales: Credenciales): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.iniciarSesion, credenciales);
  }

  /** Recupera la sesión con la cookie (al recargar la página o cuando vence el access token). */
  renovar(): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.renovar, null);
  }

  cambiarEmpresa(idPublico: string): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.empresa, { idPublico });
  }

  cerrarSesion(): Observable<void> {
    return this.http.post(API.auth.cerrarSesion, null).pipe(map(() => undefined));
  }

  /** La API responde igual exista o no el correo. */
  recuperarClave(correo: string): Observable<void> {
    return this.http.post(API.auth.recuperarClave, { correo }).pipe(map(() => undefined));
  }
}
