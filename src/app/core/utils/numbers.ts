import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * Lee un número escrito por el usuario: acepta punto o coma decimal ("20", "20.5", "20,5") y separadores de
 * miles ("1,250.50"). Devuelve `null` si no es un número. Vacío cuenta como 0.
 */
export function readNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  let text = String(value ?? '').replace(/\s/g, '');
  if (!text) {
    return 0;
  }
  if (text.includes('.') && text.includes(',')) {
    text = text.replace(/,/g, ''); // 1,250.50 → 1250.50
  } else {
    text = text.replace(',', '.'); // 20,5 → 20.5
  }
  if (!/^\d*\.?\d*$/.test(text) || text === '.') {
    return null;
  }
  return Number(text);
}

/**
 * Número con al menos dos decimales para mostrar en un campo ("20" → "20.00"). Nunca redondea: si tiene más
 * decimales (0.125 kg) los conserva. Si no es un número, lo deja igual.
 */
export function formatNumber(value: unknown, decimals = 2): string {
  const number = readNumber(value);
  if (number === null) {
    return String(value ?? '');
  }
  const fixed = number.toFixed(decimals);
  return Number(fixed) === number ? fixed : String(number);
}

/** Validador: un número mayor que cero (`numero` si no es un número; `min` si es cero o negativo). */
export function zeroAGreater(control: AbstractControl): ValidationErrors | null {
  const number = readNumber(control.value);
  if (number === null) {
    return { number: true };
  }
  return number > 0 ? null : { min: true };
}
