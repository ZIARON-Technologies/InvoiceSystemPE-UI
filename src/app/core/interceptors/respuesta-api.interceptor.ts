import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { catchError, map, throwError } from 'rxjs';

interface ApiResponse<T> {
  status: boolean;
  value: T;
  message: string;
  errorCode: string | null;
  metadata?: Record<string, string[]>;
}

function esApiResponse(valor: unknown): valor is ApiResponse<unknown> {
  return !!valor && typeof valor === 'object' && 'status' in valor && 'value' in valor;
}

/** Desempaqueta el contrato JSON de la API; descargas Blob y respuestas externas quedan intactas. */
export const respuestaApiInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    map((evento: HttpEvent<unknown>) =>
      evento instanceof HttpResponse && esApiResponse(evento.body)
        ? evento.clone({ body: evento.body.value })
        : evento,
    ),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && esApiResponse(error.error)) {
        const detalle = {
          title: error.error.message,
          codigo: error.error.errorCode,
          errors: error.error.metadata ?? {},
        };
        return throwError(
          () =>
            new HttpErrorResponse({
              error: detalle,
              headers: error.headers,
              status: error.status,
              statusText: error.statusText,
              url: error.url ?? undefined,
            }),
        );
      }
      return throwError(() => error);
    }),
  );
