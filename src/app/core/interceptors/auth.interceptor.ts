import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PREFIJO_AUTH } from '../config/api.config';
import { AuthService } from '../services/auth/auth.service';

/**
 * Agrega el token a las llamadas a nuestra API (nunca a otros dominios). Si la API responde 401 (el token
 * de 15 minutos venció), renueva la sesión con la cookie una sola vez y repite la llamada; si tampoco se
 * puede renovar, cierra la sesión con el aviso "tu sesión venció".
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const conToken = (peticion: HttpRequest<unknown>, token: string | null) =>
    token ? peticion.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : peticion;

  return next(conToken(req, auth.token())).pipe(
    catchError((error: unknown) => {
      const esAuth = req.url.startsWith(PREFIJO_AUTH);
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        esAuth ||
        !auth.token()
      ) {
        return throwError(() => error);
      }
      return auth.renovar().pipe(
        catchError((errorRenovar: unknown) => {
          auth.cerrarSesion('vencida');
          return throwError(() => errorRenovar);
        }),
        switchMap((sesion) => next(conToken(req, sesion.accessToken))),
      );
    }),
  );
};
