import { normalizar } from './menu.utils';

/** Iniciales de las dos primeras palabras: "Pollería El Buen Sabor" → "PE". */
export function iniciales(texto: string): string {
  return texto
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra[0] ?? '')
    .join('')
    .toUpperCase();
}

/** Trozo de un texto; `coincide` marca la parte que el usuario escribió. */
export interface TrozoTexto {
  texto: string;
  coincide: boolean;
}

/**
 * Parte `texto` para resaltar la primera aparición de `buscado`, sin distinguir tildes ni
 * mayúsculas: resaltar("Pollería Lima", "polleria") → [«Pollería» resaltado, « Lima»].
 */
export function resaltar(texto: string, buscado: string): TrozoTexto[] {
  const aguja = normalizar(buscado);
  const pajar = normalizar(texto);
  // Sin tildes el texto mide lo mismo; si no fuera así, los índices no servirían.
  const inicio = aguja && pajar.length === texto.trim().length ? pajar.indexOf(aguja) : -1;
  if (inicio < 0) {
    return [{ texto, coincide: false }];
  }
  const base = texto.trim();
  const fin = inicio + aguja.length;
  return [
    { texto: base.slice(0, inicio), coincide: false },
    { texto: base.slice(inicio, fin), coincide: true },
    { texto: base.slice(fin), coincide: false },
  ].filter((trozo) => trozo.texto.length > 0);
}
