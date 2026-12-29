import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { ApiResponse, PRESERVAR_RESPUESTA_API } from '../../interceptors/respuesta-api.interceptor';
import {
  Credenciales,
  DatosRegistro,
  DesafioSegundoFactor,
  EnlaceRecuperacionAbierto,
  Sesion,
} from '../../models/sesion.model';
import { CanalVerificacion } from '../../models/seguridad-cuenta.model';

/**
 * Llamadas a la API de autenticación. El access token vive solo en memoria (AuthService); el refresh
 * token viaja en una cookie HttpOnly que el navegador envía solo a /api/auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  /** Indica si el sistema envía correos (dato general: no depende del correo que se consulte). */
  correoActivo(): Observable<boolean> {
    return this.http.get<boolean>(API.auth.correoActivo);
  }

  /** Registra una cuenta sin crear una sesión automática. */
  registrar(datos: DatosRegistro): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(API.auth.registro, datos, {
      context: new HttpContext().set(PRESERVAR_RESPUESTA_API, true),
    });
  }

  /** 200 con la sesión, o 202 con un desafío si la cuenta tiene verificación en dos pasos. */
  iniciarSesion(credenciales: Credenciales): Observable<Sesion | DesafioSegundoFactor> {
    return this.http.post<Sesion | DesafioSegundoFactor>(API.auth.iniciarSesion, credenciales);
  }

  /** Segundo paso: código de la aplicación (6 dígitos) o un código de recuperación. */
  verificarSegundoFactor(desafio: string, codigo: string): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.segundoFactor, { desafio, codigo });
  }

  /** Pide al celular verificado un código de respaldo para el segundo paso (una vez por intento). */
  codigoAlCelular(desafio: string, canal: CanalVerificacion): Observable<void> {
    return this.http
      .post(API.auth.segundoFactorTelefono, { desafio, canal })
      .pipe(map(() => undefined));
  }

  /** Recupera la sesión con la cookie (al recargar la página o cuando vence el access token). */
  renovar(): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.renovar, null);
  }

  /** Abre una sesión nueva para la empresa elegida por la persona. */
  cambiarEmpresa(idPublico: string): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.empresa, { idPublico });
  }

  /** Cierra la sesión actual y revoca su token de refresco. */
  cerrarSesion(): Observable<void> {
    return this.http.post(API.auth.cerrarSesion, null).pipe(map(() => undefined));
  }

  /** La API responde igual exista o no el correo. */
  recuperarClave(correo: string): Observable<void> {
    return this.http.post(API.auth.recuperarClave, { correo }).pipe(map(() => undefined));
  }

  /** Pide un código de 6 dígitos por correo (alternativa al enlace). Responde igual exista o no el correo. */
  recuperarClaveConCodigo(correo: string): Observable<void> {
    return this.http.post(API.auth.recuperarClaveCodigo, { correo }).pipe(map(() => undefined));
  }

  /** Guarda una contraseña nueva con el código que llegó por correo. */
  restablecerClaveConCodigo(correo: string, codigo: string, claveNueva: string): Observable<void> {
    return this.http
      .post(API.auth.restablecerClaveCodigo, { correo, codigo, claveNueva })
      .pipe(map(() => undefined));
  }

  /** Pide otro enlace de confirmación sin revelar el estado de la cuenta. */
  reenviarConfirmacion(correo: string): Observable<void> {
    return this.http.post(API.auth.reenviarConfirmacion, { correo }).pipe(map(() => undefined));
  }

  /** Pide un código de 6 dígitos para confirmar el correo. Responde igual exista o no la cuenta. */
  pedirCodigoConfirmacion(correo: string): Observable<void> {
    return this.http
      .post(API.auth.reenviarConfirmacionCodigo, { correo })
      .pipe(map(() => undefined));
  }

  /** Confirma el correo con el código de 6 dígitos (alternativa al enlace). */
  confirmarCorreoConCodigo(correo: string, codigo: string): Observable<void> {
    return this.http
      .post(API.auth.confirmarCorreoCodigo, { correo, codigo })
      .pipe(map(() => undefined));
  }

  /** Confirma el correo con el token que llegó en un enlace de un solo uso. */
  confirmarCorreo(token: string): Observable<void> {
    return this.http.post(API.auth.confirmarCorreo, { token }).pipe(map(() => undefined));
  }

  /** Guarda una contraseña nueva usando el token de recuperación de un solo uso. */
  /** Abre el enlace del correo: ese enlace deja de servir y se recibe un token solo para este formulario. */
  abrirEnlaceRecuperacion(token: string): Observable<EnlaceRecuperacionAbierto> {
    return this.http.post<EnlaceRecuperacionAbierto>(API.auth.abrirEnlaceRecuperacion, { token });
  }

  restablecerClave(token: string, claveNueva: string): Observable<void> {
    return this.http
      .post(API.auth.restablecerClave, { token, claveNueva })
      .pipe(map(() => undefined));
  }
}
