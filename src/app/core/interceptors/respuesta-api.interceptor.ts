import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { catchError, from, map, mergeMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';

/** Envoltorio de respuestas JSON que devuelve el backend. */
export interface ApiResponse<T> {
  status: boolean;
  value: T;
  message: string;
  errorCode: string | null;
  messageCode?: string;
  messageCodes?: Record<string, string[]>;
  metadata?: Record<string, unknown> | null;
}

/** Permite solicitar el mensaje y el código completos sin cambiar los consumidores existentes. */
export const PRESERVAR_RESPUESTA_API = new HttpContextToken<boolean>(() => false);
function esApiResponse(valor: unknown): valor is ApiResponse<unknown> {
  return (
    !!valor &&
    typeof valor === 'object' &&
    'status' in valor &&
    typeof valor.status === 'boolean' &&
    'value' in valor &&
    'message' in valor &&
    typeof valor.message === 'string' &&
    'errorCode' in valor
  );
}

/** Conserva el código y los metadatos de la respuesta para los consumidores existentes. */
function normalizarError(error: HttpErrorResponse, cuerpo: unknown): HttpErrorResponse {
  if (!esApiResponse(cuerpo)) {
    return error;
  }
  const metadata = cuerpo.metadata ?? {};
  const errores = Object.fromEntries(
    Object.entries(metadata).filter(
      ([, valor]) => Array.isArray(valor) && valor.every((mensaje) => typeof mensaje === 'string'),
    ),
  );
  return new HttpErrorResponse({
    error: {
      ...metadata,
      ...cuerpo,
      title: cuerpo.message,
      codigo: cuerpo.errorCode,
      codigoMensaje: cuerpo.messageCode ?? null,
      codigosMensajeCampo: cuerpo.messageCodes ?? {},
      errors: errores,
      metadata,
    },
    headers: error.headers,
    status: error.status,
    statusText: error.statusText,
    url: error.url ?? undefined,
  });
}

/** Desempaqueta las respuestas de la API y conserva las descargas y respuestas externas. */
export const respuestaApiInterceptor: HttpInterceptorFn = (req, next) =>
  !req.url.startsWith(environment.apiUrl)
    ? next(req)
    : next(req).pipe(
        map((evento: HttpEvent<unknown>) =>
          evento instanceof HttpResponse &&
          !req.context.get(PRESERVAR_RESPUESTA_API) &&
          esApiResponse(evento.body)
            ? evento.clone({ body: evento.body.value })
            : evento,
        ),
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse)) {
            return throwError(() => error);
          }
          if (
            error.error instanceof Blob &&
            /(?:application\/json|\+json)(?:\s*;|$)/i.test(error.error.type)
          ) {
            return from(error.error.text()).pipe(
              map((texto) => {
                try {
                  return normalizarError(error, JSON.parse(texto));
                } catch {
                  return error;
                }
              }),
              catchError(() => [error]),
              mergeMap((normalizado) => throwError(() => normalizado)),
            );
          }
          return throwError(() => normalizarError(error, error.error));
        }),
      );
