import { IconName } from '../../../shared/components/icon/icons';

/**
 * Opción del menú lateral. Admite hasta 3 niveles:
 * - Nivel 1: sección (Ventas, Catálogos…). Siempre agrupa; se muestra resaltada.
 * - Nivel 2: pantalla (con `route`) o grupo (con `children`).
 * - Nivel 3: pantalla dentro de un grupo.
 * Las opciones con `permiso` solo se muestran si el perfil del usuario en la empresa activa lo tiene;
 * los grupos que se quedan sin opciones visibles se ocultan.
 */
export interface MenuItem {
  /** Identificador único y estable (se usa para recordar qué grupos están abiertos). */
  id: string;
  label: string;
  icon?: IconName;
  /** Ruta de Angular. Si no tiene, es un grupo y debe tener `children`. */
  route?: string;
  children?: MenuItem[];
  /** Número pequeño junto al texto (p. ej. comprobantes pendientes). */
  badge?: number;
  /** Permiso necesario para ver la opción (códigos de `PERMISOS`). */
  permiso?: string;
  /** La opción solo se muestra si el plan vigente permite integrar por API pública. */
  requiereApi?: boolean;
  /** Permisos alternativos: basta tener `permiso` o alguno de estos. */
  permisosAlternativos?: string[];
  /** Solo para el propietario de la cuenta (p. ej. el plan). */
  soloPropietario?: boolean;
  /** Se oculta cuando la configuración inicial de la empresa ya está completa. */
  ocultarConfigurada?: boolean;
}

/** Elemento del breadcrumb. Sin `route` se muestra como texto. */
export interface Breadcrumb {
  label: string;
  route?: string;
}
