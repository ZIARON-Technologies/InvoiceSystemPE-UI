import { normalize } from './menu.utils';

/** Iniciales de las dos primeras palabras: "Pollería El Buen Sabor" → "PE". */
export function initial(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
}

/** Datos de una persona con los apellidos por separado. */
export interface PersonName {
  names: string;
  paternalSurname: string;
  maternalSurname?: string | null;
}

/** Nombres y apellidos en una línea: "Wilmer Gómez Prado" (sin espacios de más). */
export function fullName(person: PersonName): string {
  return [person.names, person.paternalSurname, person.maternalSurname]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part.length > 0)
    .join(' ');
}

/** Trozo de un texto; `coincide` marca la parte que el usuario escribió. */
export interface TextChunk {
  text: string;
  matches: boolean;
}

/**
 * Parte `texto` para resaltar la primera aparición de `buscado`, sin distinguir tildes ni
 * mayúsculas: resaltar("Pollería Lima", "polleria") → [«Pollería» resaltado, « Lima»].
 */
export function highlight(text: string, searched: string): TextChunk[] {
  const needle = normalize(searched);
  const haystack = normalize(text);
  // Sin tildes el texto mide lo mismo; si no fuera así, los índices no servirían.
  const start = needle && haystack.length === text.trim().length ? haystack.indexOf(needle) : -1;
  if (start < 0) {
    return [{ text, matches: false }];
  }
  const base = text.trim();
  const end = start + needle.length;
  return [
    { text: base.slice(0, start), matches: false },
    { text: base.slice(start, end), matches: true },
    { text: base.slice(end), matches: false },
  ].filter((chunk) => chunk.text.length > 0);
}
