import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * Lee un número escrito por el usuario: acepta punto o coma decimal ("20", "20.5", "20,5") y separadores de
 * miles ("1,250.50"). Devuelve `null` si no es un número. Vacío cuenta como 0.
 */
export function leerNumero(valor: unknown): number | null {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : null;
  }
  let texto = String(valor ?? '').replace(/\s/g, '');
  if (!texto) {
    return 0;
  }
  if (texto.includes('.') && texto.includes(',')) {
    texto = texto.replace(/,/g, ''); // 1,250.50 → 1250.50
  } else {
    texto = texto.replace(',', '.'); // 20,5 → 20.5
  }
  if (!/^\d*\.?\d*$/.test(texto) || texto === '.') {
    return null;
  }
  return Number(texto);
}

/**
 * Número con al menos dos decimales para mostrar en un campo ("20" → "20.00"). Nunca redondea: si tiene más
 * decimales (0.125 kg) los conserva. Si no es un número, lo deja igual.
 */
export function formatearNumero(valor: unknown, decimales = 2): string {
  const numero = leerNumero(valor);
  if (numero === null) {
    return String(valor ?? '');
  }
  const fijo = numero.toFixed(decimales);
  return Number(fijo) === numero ? fijo : String(numero);
}

/** Validador: un número mayor que cero (`numero` si no es un número; `min` si es cero o negativo). */
export function mayorACero(control: AbstractControl): ValidationErrors | null {
  const numero = leerNumero(control.value);
  if (numero === null) {
    return { numero: true };
  }
  return numero > 0 ? null : { min: true };
}
