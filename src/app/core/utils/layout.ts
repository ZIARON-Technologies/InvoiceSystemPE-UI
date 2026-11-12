/**
 * Puntos de quiebre del layout (los mismos que usa styles.css):
 * - Escritorio (≥ 992 px): sidebar fijo a la izquierda; se puede contraer a solo iconos.
 * - Tablet y celular (< 992 px): sidebar oculto; se abre como panel sobre el contenido.
 * - Celular (< 768 px): además aparece la barra de navegación inferior.
 */
export const SIDEBAR_MOVIL_QUERY = '(max-width: 991.98px)';
export const CELULAR_QUERY = '(max-width: 767.98px)';

/**
 * `window.matchMedia` con respaldo: en pruebas (jsdom) no existe, y la app debe poder crearse igual.
 * Sin soporte se comporta como escritorio en modo claro.
 */
export function consultaMedia(query: string): Pick<MediaQueryList, 'matches' | 'addEventListener'> {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia(query);
  }
  return { matches: false, addEventListener: () => undefined };
}
