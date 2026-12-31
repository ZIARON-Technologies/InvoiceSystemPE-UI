import { Breadcrumb, MenuItem } from '../models/ui/menu.model';

/** Minúsculas, sin tildes y sin espacios extremos: "Notas de Crédito" → "notas de credito". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Filtra el menú por texto. Una opción queda si su texto coincide (con todos sus hijos)
 * o si alguno de sus descendientes coincide (solo con esas ramas).
 */
export function filtrarMenu(items: MenuItem[], termino: string): MenuItem[] {
  const t = normalizar(termino);
  if (!t) {
    return items;
  }
  return items.flatMap((item) => {
    if (normalizar(item.label).includes(t)) {
      return [item];
    }
    const hijos = filtrarMenu(item.children ?? [], t);
    return hijos.length > 0 ? [{ ...item, children: hijos }] : [];
  });
}

/** Datos de la empresa activa que deciden opciones del menú además de los permisos. */
export interface ContextoMenu {
  /** El plan vigente permite integrar por API pública. */
  permiteApi?: boolean;
  /** Es el propietario de la cuenta. */
  esPropietario?: boolean;
  /** La configuración inicial ya está completa. */
  configuracionCompleta?: boolean;
}

/**
 * Deja solo las opciones permitidas (sin `permiso` o con un permiso que el usuario tiene, o uno de sus
 * alternativos), las del propietario solo para él y oculta la configuración inicial ya completa; quita los grupos
 * que se quedan vacíos.
 */
export function menuPermitido(
  items: MenuItem[],
  tiene: (permiso: string) => boolean,
  contexto: ContextoMenu = { permiteApi: true, esPropietario: true },
): MenuItem[] {
  return items.flatMap((item) => {
    const permitido =
      !item.permiso || tiene(item.permiso) || (item.permisosAlternativos ?? []).some(tiene);
    if (
      !permitido ||
      (item.requiereApi && !contexto.permiteApi) ||
      (item.soloPropietario && !contexto.esPropietario) ||
      (item.ocultarConfigurada && contexto.configuracionCompleta)
    ) {
      return [];
    }
    if (!item.children) {
      return [item];
    }
    const hijos = menuPermitido(item.children, tiene, contexto);
    return hijos.length > 0 ? [{ ...item, children: hijos }] : [];
  });
}

/** Rutas navegables del menú, en el orden en que se muestran. */
export function rutasDelMenu(items: MenuItem[]): string[] {
  return items.flatMap((item) => [
    ...(item.route ? [item.route] : []),
    ...rutasDelMenu(item.children ?? []),
  ]);
}

/** Ids de los grupos (opciones con hijos) del menú. */
export function gruposDelMenu(items: MenuItem[]): string[] {
  return items.flatMap((item) =>
    item.children?.length ? [item.id, ...gruposDelMenu(item.children)] : [],
  );
}

/** Camino desde la raíz hasta la opción cuya ruta es `url` (vacío si no está en el menú). */
export function caminoHasta(items: MenuItem[], url: string): MenuItem[] {
  for (const item of items) {
    if (item.route === url) {
      return [item];
    }
    const resto = caminoHasta(item.children ?? [], url);
    if (resto.length > 0) {
      return [item, ...resto];
    }
  }
  return [];
}

/** Breadcrumb de una ruta: las secciones y grupos van sin enlace; la pantalla, con su ruta. */
export function breadcrumbDe(items: MenuItem[], url: string): Breadcrumb[] {
  return caminoHasta(items, url).map((item) => ({ label: item.label, route: item.route }));
}
