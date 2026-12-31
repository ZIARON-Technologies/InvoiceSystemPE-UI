import { Breadcrumb, MenuItem } from '../models/ui/menu.model';

/** Minúsculas, sin tildes y sin espacios extremos: "Notas de Crédito" → "notas de credito". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Filtra el menú por texto. Una opción queda si su texto coincide (con todos sus hijos)
 * o si alguno de sus descendientes coincide (solo con esas ramas).
 */
export function filterMenu(items: MenuItem[], term: string): MenuItem[] {
  const t = normalize(term);
  if (!t) {
    return items;
  }
  return items.flatMap((item) => {
    if (normalize(item.label).includes(t)) {
      return [item];
    }
    const children = filterMenu(item.children ?? [], t);
    return children.length > 0 ? [{ ...item, children: children }] : [];
  });
}

/** Datos de la empresa activa que deciden opciones del menú además de los permisos. */
export interface MenuContext {
  /** El plan vigente permite integrar por API pública. */
  allowsApi?: boolean;
  /** Es el propietario de la cuenta. */
  isOwner?: boolean;
  /** La configuración inicial ya está completa. */
  completeSettings?: boolean;
}

/**
 * Deja solo las opciones permitidas (sin `permiso` o con un permiso que el usuario tiene, o uno de sus
 * alternativos), las del propietario solo para él y oculta la configuración inicial ya completa; quita los grupos
 * que se quedan vacíos.
 */
export function allowedMenu(
  items: MenuItem[],
  has: (permission: string) => boolean,
  context: MenuContext = { allowsApi: true, isOwner: true },
): MenuItem[] {
  return items.flatMap((item) => {
    const allowed =
      !item.permission || has(item.permission) || (item.alternativePermissions ?? []).some(has);
    if (
      !allowed ||
      (item.requiresApi && !context.allowsApi) ||
      (item.ownerOnly && !context.isOwner) ||
      (item.hideConfigured && context.completeSettings)
    ) {
      return [];
    }
    if (!item.children) {
      return [item];
    }
    const children = allowedMenu(item.children, has, context);
    return children.length > 0 ? [{ ...item, children: children }] : [];
  });
}

/** Rutas navegables del menú, en el orden en que se muestran. */
export function menuPaths(items: MenuItem[]): string[] {
  return items.flatMap((item) => [
    ...(item.route ? [item.route] : []),
    ...menuPaths(item.children ?? []),
  ]);
}

/** Ids de los grupos (opciones con hijos) del menú. */
export function menuGroups(items: MenuItem[]): string[] {
  return items.flatMap((item) =>
    item.children?.length ? [item.id, ...menuGroups(item.children)] : [],
  );
}

/** Camino desde la raíz hasta la opción cuya ruta es `url` (vacío si no está en el menú). */
export function pathUntil(items: MenuItem[], url: string): MenuItem[] {
  for (const item of items) {
    if (item.route === url) {
      return [item];
    }
    const rest = pathUntil(item.children ?? [], url);
    if (rest.length > 0) {
      return [item, ...rest];
    }
  }
  return [];
}

/** Breadcrumb de una ruta: las secciones y grupos van sin enlace; la pantalla, con su ruta. */
export function breadcrumbOf(items: MenuItem[], url: string): Breadcrumb[] {
  return pathUntil(items, url).map((item) => ({ label: item.label, route: item.route }));
}
