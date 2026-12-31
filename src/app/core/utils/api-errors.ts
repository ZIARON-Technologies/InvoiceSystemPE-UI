import { HttpErrorResponse } from '@angular/common/http';

import { ProblemApi } from '../models/session.model';

import { tx } from '../i18n/tx';
/** Mensaje claro para un error de la API: el título que envía, o uno según el tipo de falla. */
export function errorMessage(
  error: unknown,
  byDefault = tx('core.somethingWentWrongTryAgain'),
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return byDefault;
  }
  if (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) {
    return tx('common.weCouldNotReachServer');
  }
  const problem = error.error as ProblemApi | null;
  if (error.status >= 500) {
    const tracking = problem?.traceId;
    return typeof tracking === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(tracking)
      ? tx('core.traceCode', { byDefault: byDefault, tracking: tracking })
      : byDefault;
  }
  return problem?.title || byDefault;
}

/** Códigos de error de la API que el frontend trata aparte. */
export const ERROR_CODES = {
  /** La sesión se cerró porque se inició sesión con la cuenta en otro navegador o dispositivo. */
  replacedSession: 'session-replaced',
  /** La empresa de la pantalla ya no es la de la sesión (se cambió en otra pestaña). */
  changedCompany: 'company-changed',
  /** El segundo paso del inicio de sesión venció o agotó sus intentos: hay que volver a escribir la contraseña. */
  expiredChallenge: 'expired-challenge',
  /** La cuenta exige confirmar el correo antes de entrar: se ofrece hacerlo con un código. */
  emailWithoutConfirm: 'email-not-confirmed',
  /** Acción crítica: hay que volver a escribir la contraseña (y el código si tiene dos pasos). */
  requiredReauthentication: 'reauthentication-required',
} as const;

/** Código del error de la API (extensión `codigo` del ProblemDetails), o null. */
export function errorCode(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  return (error.error as ProblemApi | null)?.code ?? null;
}

/** Identificador del mensaje en el catálogo del backend, si la respuesta lo incluye. */
export function messageCode(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  return (error.error as ProblemApi | null)?.messageCode ?? null;
}
/** Errores por campo de un 400 de la API (ValidationProblemDetails), con el primer mensaje de cada uno. */
export function errorsByField(error: unknown): Record<string, string> {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) {
    return {};
  }
  const errors = (error.error as ProblemApi | null)?.errors ?? {};
  return Object.fromEntries(
    Object.entries(errors)
      .filter(([, messages]) => messages.length > 0)
      .map(([field, messages]) => [
        field
          .replace(/^\$\.?/, '')
          .replace(
            /(^|\.)([A-Z])/g,
            (_, separator: string, letter: string) => separator + letter.toLowerCase(),
          ),
        messages[0],
      ]),
  );
}
