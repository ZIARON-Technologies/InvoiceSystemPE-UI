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
  if (error.status >= 500) {
    const seguimiento = problema?.traceId;
    return typeof seguimiento === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(seguimiento)
      ? `${porDefecto} Código de seguimiento: ${seguimiento}`
      : porDefecto;
  }
  return problema?.title || porDefecto;
}

/** Códigos de error de la API que el frontend trata aparte. */
export const CODIGOS_ERROR = {
  /** La sesión se cerró porque se inició sesión con la cuenta en otro navegador o dispositivo. */
  sesionReemplazada: 'sesion-reemplazada',
  /** La empresa de la pantalla ya no es la de la sesión (se cambió en otra pestaña). */
  empresaCambiada: 'empresa-cambiada',
  /** El segundo paso del inicio de sesión venció o agotó sus intentos: hay que volver a escribir la contraseña. */
  desafioVencido: 'desafio-vencido',
  /** La cuenta exige confirmar el correo antes de entrar: se ofrece hacerlo con un código. */
  correoSinConfirmar: 'correo-sin-confirmar',
  /** Acción crítica: hay que volver a escribir la contraseña (y el código si tiene dos pasos). */
  reautenticacionRequerida: 'reautenticacion-requerida',
} as const;

/** Código del error de la API (extensión `codigo` del ProblemDetails), o null. */
export function codigoDeError(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  return (error.error as ProblemaApi | null)?.codigo ?? null;
}

/** Identificador del mensaje en el catálogo del backend, si la respuesta lo incluye. */
export function codigoDeMensaje(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  return (error.error as ProblemaApi | null)?.codigoMensaje ?? null;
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
      .map(([campo, mensajes]) => [
        campo
          .replace(/^\$\.?/, '')
          .replace(
            /(^|\.)([A-Z])/g,
            (_, separador: string, letra: string) => separador + letra.toLowerCase(),
          ),
        mensajes[0],
      ]),
  );
}
