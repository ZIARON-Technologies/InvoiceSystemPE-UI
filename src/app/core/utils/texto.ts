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

/** Datos de una persona con los apellidos por separado. */
export interface NombrePersona {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno?: string | null;
}

/** Nombres y apellidos en una línea: "Wilmer Gómez Prado" (sin espacios de más). */
export function nombreCompleto(persona: NombrePersona): string {
  return [persona.nombres, persona.apellidoPaterno, persona.apellidoMaterno]
    .map((parte) => parte?.trim() ?? '')
    .filter((parte) => parte.length > 0)
    .join(' ');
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
