import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable, inject } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { API } from '../../config/api.config';

/** Máximo de reportes por pestaña, para no saturar la API si algo falla en bucle. */
const MAXIMO_REPORTES = 10;

/**
 * Reporta a la API los errores no controlados del navegador (`POST api/telemetria/errores-cliente`). Usa
 * `HttpBackend` (sin interceptores: si el reporte falla, no se reintenta, no renueva la sesión ni abre ventanas). Envía
 * solo el tipo, el mensaje, la pantalla sin parámetros ni fragmento, la pila y la versión; nunca datos de formularios.
 * La API vuelve a depurar el texto y toma la identidad de la sesión, no del cuerpo. Los errores HTTP no se reportan
 * aquí: la API ya los registra con su código de seguimiento.
 */
@Injectable({ providedIn: 'root' })
export class ReporteErroresService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly enviados = new Set<string>();

  reportar(error: unknown): void {
    if (error instanceof HttpErrorResponse || this.enviados.size >= MAXIMO_REPORTES) {
      return;
    }
    const real = (error as { rejection?: unknown } | null)?.rejection ?? error;
    const mensaje = (real instanceof Error ? real.message : String(real)).slice(0, 500);
    const clave = mensaje.slice(0, 120);
    if (!mensaje.trim() || this.enviados.has(clave)) {
      return;
    }
    this.enviados.add(clave);
    const cuerpo = {
      tipo: real === error ? 'error' : 'promesa',
      mensaje,
      ruta: globalThis.location?.pathname ?? null,
      pila: real instanceof Error ? (real.stack ?? '').slice(0, 4000) : null,
      version: environment.appVersion,
      correlacion: null,
    };
    this.http
      .post(API.erroresCliente, cuerpo, { withCredentials: true })
      .subscribe({ error: () => undefined });
  }
}

/** Manejador global: conserva el comportamiento de Angular (consola) y además reporta el error. */
@Injectable()
export class ManejadorErroresGlobal extends ErrorHandler {
  private readonly reporte = inject(ReporteErroresService);

  override handleError(error: unknown): void {
    super.handleError(error);
    try {
      this.reporte.reportar(error);
    } catch {
      // Reportar nunca debe provocar otro error.
    }
  }
}
