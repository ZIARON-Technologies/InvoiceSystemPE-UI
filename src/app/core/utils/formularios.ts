import { AbstractControl, FormGroup } from '@angular/forms';

import { erroresPorCampo } from './errores-api';

/**
 * Mensaje de error de un campo, o null. Se muestra al salir del campo o al intentar enviar.
 * Primero el que devolvió la API (`api`), luego el primero de `mensajes` que aplique.
 *
 *   errorCampo(form.controls.ruc, enviado(), { required: 'Escribe el RUC.', pattern: 'Son 11 dígitos.' })
 */
export function errorCampo(
  control: AbstractControl,
  enviado: boolean,
  mensajes: Record<string, string> = {},
): string | null {
  if (!control.invalid || !(control.touched || enviado)) {
    return null;
  }
  const errores = control.errors ?? {};
  if (typeof errores['api'] === 'string') {
    return errores['api'];
  }
  const clave = Object.keys(mensajes).find((k) => k in errores);
  return clave ? mensajes[clave] : 'Revisa este campo.';
}

/**
 * Pone en cada control el error por campo que devolvió la API (400). Devuelve true si había alguno.
 * El error se borra solo cuando el usuario cambia el valor.
 */
export function aplicarErroresApi(form: FormGroup, error: unknown): boolean {
  const errores = erroresPorCampo(error);
  let aplicado = false;
  for (const [campo, mensaje] of Object.entries(errores)) {
    // La API indica las listas como `items[0].cantidad`; Angular las busca como `items.0.cantidad`.
    const control = form.get(campo.replace(/\[(\d+)\]/g, '.$1'));
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), api: mensaje });
      control.markAsTouched();
      aplicado = true;
    }
  }
  return aplicado;
}

/** Texto limpio o null (para campos opcionales). */
export function textoONull(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim();
  return limpio === '' ? null : limpio;
}
