/**
 * Lectura y escritura segura en localStorage: en modo privado o con el almacenamiento
 * bloqueado puede fallar, y la app debe seguir funcionando con su valor por defecto.
 * Solo para preferencias de pantalla (tema, sidebar, correo recordado), nunca el token de
 * sesión ni datos sensibles.
 */
export function leerPreferencia(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

export function guardarPreferencia(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento: la preferencia dura solo mientras la pestaña esté abierta.
  }
}

export function borrarPreferencia(clave: string): void {
  try {
    localStorage.removeItem(clave);
  } catch {
    // Nada que borrar.
  }
}
