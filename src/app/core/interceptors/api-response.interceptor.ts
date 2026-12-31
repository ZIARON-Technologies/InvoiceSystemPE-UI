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
export const PRESERVE_API_RESPONSE = new HttpContextToken<boolean>(() => false);
function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    'status' in value &&
    typeof value.status === 'boolean' &&
    'value' in value &&
    'message' in value &&
    typeof value.message === 'string' &&
    'errorCode' in value
  );
}

/** Conserva el código y los metadatos de la respuesta para los consumidores existentes. */
function normalizeError(error: HttpErrorResponse, body: unknown): HttpErrorResponse {
  if (!isApiResponse(body)) {
    return error;
  }
  const metadata = body.metadata ?? {};
  const errors = Object.fromEntries(
    Object.entries(metadata).filter(
      ([, value]) => Array.isArray(value) && value.every((message) => typeof message === 'string'),
    ),
  );
  return new HttpErrorResponse({
    error: {
      ...metadata,
      ...body,
      title: body.message,
      code: body.errorCode,
      messageCode: body.messageCode ?? null,
      fieldMessageCodes: body.messageCodes ?? {},
      errors: errors,
      metadata,
    },
    headers: error.headers,
    status: error.status,
    statusText: error.statusText,
    url: error.url ?? undefined,
  });
}

/** Desempaqueta las respuestas de la API y conserva las descargas y respuestas externas. */
export const apiResponseInterceptor: HttpInterceptorFn = (req, next) =>
  !req.url.startsWith(environment.apiUrl)
    ? next(req)
    : next(req).pipe(
        map((event: HttpEvent<unknown>) =>
          event instanceof HttpResponse &&
          !req.context.get(PRESERVE_API_RESPONSE) &&
          isApiResponse(event.body)
            ? event.clone({ body: event.body.value })
            : event,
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
              map((text) => {
                try {
                  return normalizeError(error, JSON.parse(text));
                } catch {
                  return error;
                }
              }),
              catchError(() => [error]),
              mergeMap((normalized) => throwError(() => normalized)),
            );
          }
          return throwError(() => normalizeError(error, error.error));
        }),
      );
