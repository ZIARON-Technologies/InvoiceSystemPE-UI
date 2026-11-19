import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import {
  Credenciales,
  DatosRegistro,
  DesafioSegundoFactor,
  Sesion,
} from '../../models/sesion.model';
import { CanalVerificacion } from '../../models/seguridad-cuenta.model';

/** Disponibilidad de la demo sin registro. */
export interface EstadoDemo {
  habilitada: boolean;
  horasVigencia: number;
}

/**
 * Llamadas a la API de autenticación. El access token vive solo en memoria (AuthService); el refresh
 * token viaja en una cookie HttpOnly que el navegador envía solo a /api/auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  /** Registra una cuenta sin crear una sesión automática. */
  registrar(datos: DatosRegistro): Observable<void> {
    return this.http.post<void>(API.auth.registro, datos);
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

  /** Si la demo sin registro está disponible (solo en ambientes de prueba). */
  estadoDemo(): Observable<EstadoDemo> {
    return this.http.get<EstadoDemo>(API.auth.demo);
  }

  /** Entra a la demo: crea una empresa ficticia solo para este visitante y abre su sesión. */
  iniciarDemo(): Observable<Sesion> {
    return this.http.post<Sesion>(API.auth.demo, null);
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
  restablecerClave(token: string, claveNueva: string): Observable<void> {
    return this.http
      .post(API.auth.restablecerClave, { token, claveNueva })
      .pipe(map(() => undefined));
  }
}
