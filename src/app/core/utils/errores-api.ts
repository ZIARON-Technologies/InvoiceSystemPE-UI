import { HttpErrorResponse } from '@angular/common/http';

import { ProblemaApi } from '../models/sesion.model';

/** Mensaje claro para un error de la API: el título que envía, o uno según el tipo de falla. */
export function mensajeDeError(
  error: unknown,
  porDefecto = 'Algo salió mal. Intenta de nuevo.',
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return porDefecto;
  }
  if (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) {
    return 'No pudimos conectar con el servidor. Revisa tu internet e intenta de nuevo.';
  }
  const problema = error.error as ProblemaApi | null;
  return problema?.title && error.status < 500 ? problema.title : porDefecto;
}

/** Errores por campo de un 400 de la API (ValidationProblemDetails), con el primer mensaje de cada uno. */
export function erroresPorCampo(error: unknown): Record<string, string> {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) {
    return {};
  }
  const errores = (error.error as ProblemaApi | null)?.errors ?? {};
  return Object.fromEntries(
    Object.entries(errores)
      .filter(([, mensajes]) => mensajes.length > 0)
      .map(([campo, mensajes]) => [campo.charAt(0).toLowerCase() + campo.slice(1), mensajes[0]]),
  );
}
