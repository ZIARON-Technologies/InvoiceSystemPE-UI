import { PERMISOS, PERMISOS_PLATAFORMA } from '../models/permisos';
import { MenuItem } from '../models/ui/menu.model';

/**
 * Menú lateral (hasta 3 niveles, ver `MenuItem`). Es la única fuente de los textos:
 * el título de cada página y el breadcrumb se arman a partir de aquí (`PageService`).
 * Toda ruta nueva se registra aquí y en el archivo de rutas de su feature, con el mismo permiso.
 */
export const MENU: MenuItem[] = [
  {
    id: 'panel',
    label: 'Panel principal',
    icon: 'layout-dashboard',
    children: [{ id: 'inicio', label: 'Inicio', icon: 'house', route: '/inicio' }],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    icon: 'shopping-cart',
    children: [
      {
        id: 'emitir',
        label: 'Emitir comprobante',
        icon: 'file-plus-2',
        route: '/ventas/emitir',
        permiso: PERMISOS.comprobantesEmitir,
        permisosAlternativos: [PERMISOS.notasEmitir],
      },
      {
        id: 'comprobantes',
        label: 'Comprobantes',
        icon: 'files',
        children: [
          {
            id: 'facturas',
            label: 'Facturas electrónicas',
            route: '/ventas/comprobantes/facturas',
            permiso: PERMISOS.comprobantesVer,
          },
          {
            id: 'boletas',
            label: 'Boletas electrónicas',
            route: '/ventas/comprobantes/boletas',
            permiso: PERMISOS.comprobantesVer,
          },
          {
            id: 'notas-credito',
            label: 'Notas de crédito',
            route: '/ventas/comprobantes/notas-credito',
            permiso: PERMISOS.comprobantesVer,
          },
          {
            id: 'notas-debito',
            label: 'Notas de débito',
            route: '/ventas/comprobantes/notas-debito',
            permiso: PERMISOS.comprobantesVer,
          },
        ],
      },
      {
        id: 'guias-remision',
        label: 'Guías de remisión',
        icon: 'truck',
        children: [
          {
            id: 'guia-nueva',
            label: 'Emitir guía',
            route: '/ventas/emitir-guia',
            permiso: PERMISOS.guiasEmitir,
          },
          {
            id: 'guias',
            label: 'Guías emitidas',
            route: '/ventas/guias',
            permiso: PERMISOS.guiasVer,
          },
        ],
      },
      {
        id: 'resumenes',
        label: 'Resúmenes y bajas',
        icon: 'archive',
        route: '/ventas/resumenes',
        permiso: PERMISOS.comprobantesAnular,
      },
    ],
  },
  {
    id: 'catalogos',
    label: 'Catálogos',
    icon: 'book-open',
    children: [
      {
        id: 'clientes',
        label: 'Clientes',
        icon: 'users',
        route: '/catalogos/clientes',
        permiso: PERMISOS.clientesVer,
      },
      {
        id: 'productos',
        label: 'Productos',
        icon: 'package',
        route: '/catalogos/productos',
        permiso: PERMISOS.productosVer,
      },
    ],
  },
  {
    id: 'reportes',
    label: 'Reportes',
    icon: 'chart-column',
    children: [
      {
        id: 'ventas-periodo',
        label: 'Ventas por período',
        icon: 'chart-column',
        route: '/reportes/ventas',
        permiso: PERMISOS.reportesVer,
      },
    ],
  },
  {
    id: 'configuracion',
    label: 'Configuración',
    icon: 'settings',
    children: [
      {
        id: 'inicio-guiado',
        label: 'Configuración inicial',
        icon: 'list-checks',
        route: '/configuracion/inicio-guiado',
        permiso: PERMISOS.empresaEditar,
        ocultarConfigurada: true,
      },
      {
        id: 'empresa',
        label: 'Datos de la empresa',
        icon: 'building-2',
        route: '/configuracion/empresa',
        permiso: PERMISOS.empresaEditar,
      },
      {
        id: 'series',
        label: 'Series y numeración',
        icon: 'list-ordered',
        route: '/configuracion/series',
        permiso: PERMISOS.empresaEditar,
      },
      {
        id: 'certificado',
        label: 'Certificado digital',
        icon: 'shield-check',
        route: '/configuracion/certificado',
        permiso: PERMISOS.empresaCredenciales,
      },
      {
        id: 'integraciones',
        label: 'Integraciones',
        icon: 'webhook',
        children: [
          {
            id: 'api-keys',
            label: 'API keys',
            route: '/configuracion/api-keys',
            permiso: PERMISOS.integracionesAdministrar,
            requiereApi: true,
          },
          {
            id: 'webhooks',
            label: 'Webhooks',
            route: '/configuracion/webhooks',
            permiso: PERMISOS.integracionesAdministrar,
          },
        ],
      },
      {
        id: 'plan',
        label: 'Plan y facturación',
        icon: 'credit-card',
        route: '/configuracion/plan',
        permiso: PERMISOS.empresaEditar,
        soloPropietario: true,
      },
    ],
  },
  {
    id: 'seguridad',
    label: 'Seguridad',
    icon: 'shield',
    children: [
      {
        id: 'usuarios',
        label: 'Usuarios',
        icon: 'user-cog',
        route: '/seguridad/usuarios',
        permiso: PERMISOS.seguridadAdministrar,
      },
      {
        id: 'perfiles',
        label: 'Perfiles y permisos',
        icon: 'list-checks',
        route: '/seguridad/perfiles',
        permiso: PERMISOS.seguridadAdministrar,
      },
      {
        id: 'actividad-empresa',
        label: 'Actividad',
        icon: 'history',
        route: '/seguridad/actividad',
        permiso: PERMISOS.auditoriaVer,
      },
    ],
  },
  {
    id: 'plataforma',
    label: 'Plataforma',
    icon: 'shield-check',
    children: [
      {
        id: 'plataforma-cuentas',
        label: 'Cuentas',
        icon: 'building-2',
        route: '/plataforma/cuentas',
        permiso: PERMISOS_PLATAFORMA.pagosConsultar,
      },
      {
        id: 'plataforma-pagos',
        label: 'Pagos y vouchers',
        icon: 'banknote',
        route: '/plataforma/pagos',
        permiso: PERMISOS_PLATAFORMA.pagosConsultar,
      },
      {
        id: 'plataforma-comercial',
        label: 'Planes, cupones y bancos',
        icon: 'settings',
        route: '/plataforma/comercial',
        permiso: PERMISOS_PLATAFORMA.pagosConsultar,
      },
      {
        id: 'plataforma-personalizados',
        label: 'Planes a medida',
        icon: 'package',
        route: '/plataforma/planes-a-medida',
        permiso: PERMISOS_PLATAFORMA.pagosConsultar,
      },
      {
        id: 'plataforma-permisos',
        label: 'Permisos de plataforma',
        icon: 'key-round',
        route: '/plataforma/permisos',
        permiso: PERMISOS_PLATAFORMA.permisosAdministrar,
      },
      {
        id: 'plataforma-auditoria',
        label: 'Auditoría y eventos',
        icon: 'history',
        route: '/plataforma/auditoria',
        permiso: PERMISOS_PLATAFORMA.auditoriaConsultar,
      },
    ],
  },
];
