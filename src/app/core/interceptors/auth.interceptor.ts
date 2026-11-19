import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PREFIJO_AUTH } from '../config/api.config';
import { ProblemaApi } from '../models/sesion.model';
import { AuthService } from '../services/auth/auth.service';
import { ReautenticacionService } from '../services/auth/reautenticacion.service';
import { CODIGOS_ERROR, codigoDeError } from '../utils/errores-api';

/** Cabecera con la empresa que ve el usuario en pantalla; la API rechaza (409) la que no sea la de la sesión. */
export const CABECERA_EMPRESA = 'X-Empresa';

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
  const reauth = inject(ReautenticacionService);
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const esAuth = req.url.startsWith(PREFIJO_AUTH);
  const empresaEnPantalla = auth.empresa()?.idPublico ?? '';
  const preparar = (token: string | null): HttpRequest<unknown> => {
    const cabeceras: Record<string, string> = esAuth
      ? {}
      : { [CABECERA_EMPRESA]: empresaEnPantalla };
    if (token) {
      cabeceras['Authorization'] = `Bearer ${token}`;
    }
    return req.clone({ setHeaders: cabeceras });
  };

  return next(preparar(auth.token())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || esAuth) {
        return throwError(() => error);
      }
      if (error.status === 409 && codigoDeError(error) === CODIGOS_ERROR.empresaCambiada) {
        auth.sincronizar();
        return throwError(() => error);
      }
      if (error.status === 403 && codigoDeError(error) === CODIGOS_ERROR.reautenticacionRequerida) {
        // Acción crítica: se pide la contraseña (y el código) y, si se confirma, se repite con el token nuevo.
        const requiereCodigo = (error.error as ProblemaApi | null)?.requiereCodigo === true;
        return reauth
          .solicitar(requiereCodigo)
          .pipe(
            switchMap((confirmado) =>
              confirmado ? next(preparar(auth.token())) : throwError(() => error),
            ),
          );
      }
      if (error.status !== 401 || !auth.token()) {
        return throwError(() => error);
      }
      return auth.renovar().pipe(
        catchError((errorRenovar: unknown) => {
          auth.cerrarSesion(
            codigoDeError(errorRenovar) === CODIGOS_ERROR.sesionReemplazada
              ? 'reemplazada'
              : 'vencida',
          );
          return throwError(() => errorRenovar);
        }),
        switchMap((sesion) => {
          // Se repite con la empresa de la pantalla: si era otra, la API la rechaza y aquí se avisa.
          if (empresaEnPantalla) {
            auth.avisarSiCambioLaEmpresa(empresaEnPantalla, sesion);
          }
          return next(preparar(sesion.accessToken));
        }),
      );
    }),
  );
};
