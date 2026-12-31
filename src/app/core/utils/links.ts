/**
 * Token de un enlace de un solo uso (confirmar correo, crear contraseña). La API lo envía en el fragmento
 * (`#token=…`), que el navegador nunca manda al servidor. Se acepta también el fragmento con el token solo.
 */
export function fragmentToken(fragment: string | null): string | null {
  if (!fragment) {
    return null;
  }
  const value = fragment.startsWith('token=') ? fragment.slice('token='.length) : fragment;
  try {
    return decodeURIComponent(value).trim() || null;
  } catch {
    return null;
  }
}
