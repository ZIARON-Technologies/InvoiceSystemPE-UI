/**
 * Lectura y escritura segura en localStorage: en modo privado o con el almacenamiento
 * bloqueado puede fallar, y la app debe seguir funcionando con su valor por defecto.
 * Solo para preferencias de pantalla (tema, sidebar, correo recordado), nunca el token de
 * sesión ni datos sensibles.
 */
export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function savePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento: la preferencia dura solo mientras la pestaña esté abierta.
  }
}

export function deletePreference(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nada que borrar.
  }
}
