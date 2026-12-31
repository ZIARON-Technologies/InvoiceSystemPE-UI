import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable, inject } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { API } from '../../config/api.config';

/** Máximo de reportes por pestaña, para no saturar la API si algo falla en bucle. */
const REPORT_MAX = 10;

/**
 * Reporta a la API los errores no controlados del navegador (`POST api/telemetry/client-errors`). Usa
 * `HttpBackend` (sin interceptores: si el reporte falla, no se reintenta, no renueva la sesión ni abre ventanas). Envía
 * solo el tipo, el mensaje, la pantalla sin parámetros ni fragmento, la pila y la versión; nunca datos de formularios.
 * La API vuelve a depurar el texto y toma la identidad de la sesión, no del cuerpo. Los errores HTTP no se reportan
 * aquí: la API ya los registra con su código de seguimiento.
 */
@Injectable({ providedIn: 'root' })
export class ErrorReportService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly sentItems = new Set<string>();

  report(error: unknown): void {
    if (error instanceof HttpErrorResponse || this.sentItems.size >= REPORT_MAX) {
      return;
    }
    const real = (error as { rejection?: unknown } | null)?.rejection ?? error;
    const message = (real instanceof Error ? real.message : String(real)).slice(0, 500);
    const key = message.slice(0, 120);
    if (!message.trim() || this.sentItems.has(key)) {
      return;
    }
    this.sentItems.add(key);
    const body = {
      type: real === error ? 'error' : 'promise',
      message,
      path: globalThis.location?.pathname ?? null,
      stack: real instanceof Error ? (real.stack ?? '').slice(0, 4000) : null,
      version: environment.appVersion,
      correlation: null,
    };
    this.http
      .post(API.customerErrors, body, { withCredentials: true })
      .subscribe({ error: () => undefined });
  }
}

/** Manejador global: conserva el comportamiento de Angular (consola) y además reporta el error. */
@Injectable()
export class GlobalErrorHandler extends ErrorHandler {
  private readonly report = inject(ErrorReportService);

  override handleError(error: unknown): void {
    super.handleError(error);
    try {
      this.report.report(error);
    } catch {
      // Reportar nunca debe provocar otro error.
    }
  }
}
