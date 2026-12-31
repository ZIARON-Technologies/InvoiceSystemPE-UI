import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { ApiResponse, PRESERVE_API_RESPONSE } from '../../interceptors/api-response.interceptor';
import {
  Credentials,
  RecordData,
  SecondFactorChallenge,
  Session,
} from '../../models/session.model';
import { VerificationChannel } from '../../models/account-security.model';

/**
 * Llamadas a la API de autenticación. El access token vive solo en memoria (AuthService); el refresh
 * token viaja en una cookie HttpOnly que el navegador envía solo a /api/auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  /** Indica si el sistema envía correos (dato general: no depende del correo que se consulte). */
  activeEmail(): Observable<boolean> {
    return this.http.get<boolean>(API.auth.activeEmail);
  }

  /** Registra una cuenta sin crear una sesión automática. */
  register(data: RecordData): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(API.auth.record, data, {
      context: new HttpContext().set(PRESERVE_API_RESPONSE, true),
    });
  }

  /** 200 con la sesión, o 202 con un desafío si la cuenta tiene verificación en dos pasos. */
  signIn(credentials: Credentials): Observable<Session | SecondFactorChallenge> {
    return this.http.post<Session | SecondFactorChallenge>(API.auth.signIn, credentials);
  }

  /** Segundo paso: código de la aplicación (6 dígitos) o un código de recuperación. */
  verifySecondFactor(challenge: string, code: string): Observable<Session> {
    return this.http.post<Session>(API.auth.secondFactor, { challenge, code });
  }

  /** Pide al celular verificado un código de respaldo para el segundo paso (una vez por intento). */
  codeOnMobile(challenge: string, channel: VerificationChannel): Observable<void> {
    return this.http
      .post(API.auth.phoneSecondFactor, { challenge, channel })
      .pipe(map(() => undefined));
  }

  /** Recupera la sesión con la cookie (al recargar la página o cuando vence el access token). */
  renew(): Observable<Session> {
    return this.http.post<Session>(API.auth.renew, null);
  }

  /** Abre una sesión nueva para la empresa elegida por la persona. */
  changeCompany(publicId: string): Observable<Session> {
    return this.http.post<Session>(API.auth.company, { publicId });
  }

  /** Cierra la sesión actual y revoca su token de refresco. */
  signOut(): Observable<void> {
    return this.http.post(API.auth.signOut, null).pipe(map(() => undefined));
  }

  /** La API responde igual exista o no el correo. */
  recoverPassword(email: string): Observable<void> {
    return this.http.post(API.auth.recoverPassword, { email }).pipe(map(() => undefined));
  }

  /** Pide un código de 6 dígitos por correo (alternativa al enlace). Responde igual exista o no el correo. */
  recoverPasswordWithCode(email: string): Observable<void> {
    return this.http.post(API.auth.recoverCodePassword, { email }).pipe(map(() => undefined));
  }

  /** Guarda una contraseña nueva con el código que llegó por correo. */
  resetPasswordWithCode(email: string, code: string, newPassword: string): Observable<void> {
    return this.http
      .post(API.auth.resetCodePassword, { email, code, newPassword })
      .pipe(map(() => undefined));
  }

  /** Pide otro enlace de confirmación sin revelar el estado de la cuenta. */
  resendConfirmation(email: string): Observable<void> {
    return this.http.post(API.auth.resendConfirmation, { email }).pipe(map(() => undefined));
  }

  /** Pide un código de 6 dígitos para confirmar el correo. Responde igual exista o no la cuenta. */
  requestConfirmationCode(email: string): Observable<void> {
    return this.http
      .post(API.auth.resendCodeConfirmation, { email })
      .pipe(map(() => undefined));
  }

  /** Confirma el correo con el código de 6 dígitos (alternativa al enlace). */
  confirmEmailWithCode(email: string, code: string): Observable<void> {
    return this.http
      .post(API.auth.confirmCodeEmail, { email, code })
      .pipe(map(() => undefined));
  }

  /** Confirma el correo con el token que llegó en un enlace de un solo uso. */
  confirmEmail(token: string): Observable<void> {
    return this.http.post(API.auth.confirmEmail, { token }).pipe(map(() => undefined));
  }

  /** Guarda una contraseña nueva usando el token de recuperación de un solo uso. */
  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http
      .post(API.auth.resetPassword, { token, newPassword })
      .pipe(map(() => undefined));
  }
}
