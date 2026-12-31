import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AUTH_PREFIX } from '../config/api.config';
import { ProblemApi } from '../models/session.model';
import { AuthService } from '../services/auth/auth.service';
import { ReauthenticationService } from '../services/auth/reauthentication.service';
import { ERROR_CODES, errorCode } from '../utils/api-errors';

/** Cabecera con la empresa que ve el usuario en pantalla; la API rechaza (409) la que no sea la de la sesión. */
export const COMPANY_HEADER = 'X-Company';

/**
 * Llamadas a nuestra API (nunca a otros dominios):
 * - Agrega el token y la empresa de la pantalla (`X-Empresa`). La empresa se toma al crear la llamada y se
 *   conserva al repetirla: si mientras tanto se cambió de empresa en otra pestaña, la API la rechaza en vez
 *   de registrarla en la empresa equivocada.
 * - Si la API responde 401 (el token de 15 minutos venció), renueva la sesión con la cookie una sola vez y
 *   repite la llamada. Si tampoco se puede renovar, cierra la sesión con el aviso que corresponda: "tu
 *   sesión venció" o "se inició sesión con tu cuenta en otro dispositivo".
 * - Si la API responde 403 `reautenticacion-requerida` (acción crítica), abre "Confirma que eres tú" y, si la
 *   persona confirma, repite la llamada con el token nuevo.
 * - Si la API responde que la empresa cambió en otra pestaña, pone la pestaña al día y deja pasar el
 *   error (la pantalla muestra su mensaje).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const reauth = inject(ReauthenticationService);
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const isAuth = req.url.startsWith(AUTH_PREFIX);
  const companyInScreen = auth.company()?.publicId ?? '';
  const prepare = (token: string | null): HttpRequest<unknown> => {
    const headers: Record<string, string> = isAuth
      ? {}
      : { [COMPANY_HEADER]: companyInScreen };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return req.clone({ setHeaders: headers });
  };

  return next(prepare(auth.token())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || isAuth) {
        return throwError(() => error);
      }
      if (error.status === 409 && errorCode(error) === ERROR_CODES.changedCompany) {
        auth.sync();
        return throwError(() => error);
      }
      if (error.status === 403 && errorCode(error) === ERROR_CODES.requiredReauthentication) {
        // Acción crítica: se pide la contraseña (y el código) y, si se confirma, se repite con el token nuevo.
        const requiresCode = (error.error as ProblemApi | null)?.requiresCode === true;
        return reauth
          .request(requiresCode)
          .pipe(
            switchMap((confirmed) =>
              confirmed ? next(prepare(auth.token())) : throwError(() => error),
            ),
          );
      }
      if (error.status !== 401 || !auth.token()) {
        return throwError(() => error);
      }
      return auth.renew().pipe(
        catchError((errorRenew: unknown) => {
          auth.signOut(
            errorCode(errorRenew) === ERROR_CODES.replacedSession
              ? 'replaced'
              : 'expired',
          );
          return throwError(() => errorRenew);
        }),
        switchMap((session) => {
          // Se repite con la empresa de la pantalla: si era otra, la API la rechaza y aquí se avisa.
          if (companyInScreen) {
            auth.notifyCompanyChangeIf(companyInScreen, session);
          }
          return next(prepare(session.accessToken));
        }),
      );
    }),
  );
};
