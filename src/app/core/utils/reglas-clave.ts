/** Reglas de la contraseña: las mismas que valida la API (ReglasCuenta). */
export interface ReglaClave {
  texto: string;
  cumple: (clave: string) => boolean;
}

export const REGLAS_CLAVE: ReglaClave[] = [
  { texto: 'Al menos 8 caracteres', cumple: (c) => c.length >= 8 },
  { texto: 'Una letra', cumple: (c) => /\p{L}/u.test(c) },
  { texto: 'Un número', cumple: (c) => /\d/.test(c) },
];

export function claveValida(clave: string): boolean {
  return clave.length <= 100 && REGLAS_CLAVE.every((regla) => regla.cumple(clave));
}
