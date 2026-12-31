import { AbstractControl, FormGroup } from '@angular/forms';

import { errorsByField } from './api-errors';

import { tx } from '../i18n/tx';
/**
 * Mensaje de error de un campo, o null. Se muestra al salir del campo o al intentar enviar.
 * Primero el que devolvió la API (`api`), luego el primero de `mensajes` que aplique.
 *
 *   errorCampo(form.controls.ruc, enviado(), { required: 'Escribe el RUC.', pattern: 'Son 11 dígitos.' })
 */
export function fieldError(
  control: AbstractControl,
  sent: boolean,
  messages: Record<string, string> = {},
): string | null {
  if (!control.invalid || !(control.touched || sent)) {
    return null;
  }
  const errors = control.errors ?? {};
  if (typeof errors['api'] === 'string') {
    return errors['api'];
  }
  const key = Object.keys(messages).find((k) => k in errors);
  return key ? messages[key] : tx('core.checkField');
}

/**
 * Pone en cada control el error por campo que devolvió la API (400). Devuelve true si había alguno.
 * El error se borra solo cuando el usuario cambia el valor.
 */
export function applyErrorsApi(form: FormGroup, error: unknown): boolean {
  const errors = errorsByField(error);
  let applied = false;
  for (const [field, message] of Object.entries(errors)) {
    // La API indica las listas como `items[0].cantidad`; Angular las busca como `items.0.cantidad`.
    const control = form.get(field.replace(/\[(\d+)\]/g, '.$1'));
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), api: message });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}

/** Texto limpio o null (para campos opcionales). */
export function nullOText(value: string | null | undefined): string | null {
  const clean = (value ?? '').trim();
  return clean === '' ? null : clean;
}
