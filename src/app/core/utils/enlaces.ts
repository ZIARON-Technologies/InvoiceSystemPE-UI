/**
 * Token de un enlace de un solo uso (confirmar correo, crear contraseña). La API lo envía en el fragmento
 * (`#token=…`), que el navegador nunca manda al servidor. Se acepta también el fragmento con el token solo.
 */
export function tokenDelFragmento(fragmento: string | null): string | null {
  if (!fragmento) {
    return null;
  }
  const valor = fragmento.startsWith('token=') ? fragmento.slice('token='.length) : fragmento;
  try {
    return decodeURIComponent(valor).trim() || null;
  } catch {
    return null;
  }
}
