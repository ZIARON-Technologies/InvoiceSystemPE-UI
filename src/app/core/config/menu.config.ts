import { PERMISSIONS, PLATFORM_PERMISSIONS } from '../models/permissions';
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
    children: [{ id: 'start', label: 'Inicio', icon: 'house', route: '/start' }],
  },
  {
    id: 'sales',
    label: 'Ventas',
    icon: 'shopping-cart',
    children: [
      {
        id: 'issue',
        label: 'Emitir comprobante',
        icon: 'file-plus-2',
        route: '/sales/issue',
        permission: PERMISSIONS.documentsIssue,
        alternativePermissions: [PERMISSIONS.notesIssue],
      },
      {
        id: 'documents',
        label: 'Comprobantes',
        icon: 'files',
        children: [
          {
            id: 'invoices',
            label: 'Facturas electrónicas',
            route: '/sales/documents/invoices',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'receipts',
            label: 'Boletas electrónicas',
            route: '/sales/documents/receipts',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'credit-notes',
            label: 'Notas de crédito',
            route: '/sales/documents/credit-notes',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'debit-notes',
            label: 'Notas de débito',
            route: '/sales/documents/debit-notes',
            permission: PERMISSIONS.viewDocuments,
          },
        ],
      },
      {
        id: 'despatch-advices',
        label: 'Guías de remisión',
        icon: 'truck',
        children: [
          {
            id: 'guia-nueva',
            label: 'Emitir guía',
            route: '/sales/issue-despatch-advice',
            permission: PERMISSIONS.issueDespatchAdvices,
          },
          {
            id: 'despatch-advices',
            label: 'Guías emitidas',
            route: '/sales/despatch-advices',
            permission: PERMISSIONS.viewDespatchAdvices,
          },
        ],
      },
      {
        id: 'summaries',
        label: 'Resúmenes y bajas',
        icon: 'archive',
        route: '/sales/summaries',
        permission: PERMISSIONS.documentsVoid,
      },
    ],
  },
  {
    id: 'catalogs',
    label: 'Catálogos',
    icon: 'book-open',
    children: [
      {
        id: 'customers',
        label: 'Clientes',
        icon: 'users',
        route: '/catalogs/customers',
        permission: PERMISSIONS.viewCustomers,
      },
      {
        id: 'products',
        label: 'Productos',
        icon: 'package',
        route: '/catalogs/products',
        permission: PERMISSIONS.viewProducts,
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reportes',
    icon: 'chart-column',
    children: [
      {
        id: 'ventas-periodo',
        label: 'Ventas por período',
        icon: 'chart-column',
        route: '/reports/sales',
        permission: PERMISSIONS.viewReports,
      },
    ],
  },
  {
    id: 'settings',
    label: 'Configuración',
    icon: 'settings',
    children: [
      {
        id: 'guided-setup',
        label: 'Configuración inicial',
        icon: 'list-checks',
        route: '/settings/guided-setup',
        permission: PERMISSIONS.companyEdit,
        hideConfigured: true,
      },
      {
        id: 'company',
        label: 'Datos de la empresa',
        icon: 'building-2',
        route: '/settings/company',
        permission: PERMISSIONS.companyEdit,
      },
      {
        id: 'series',
        label: 'Series y numeración',
        icon: 'list-ordered',
        route: '/settings/series',
        permission: PERMISSIONS.companyEdit,
      },
      {
        id: 'certificate',
        label: 'Certificado digital',
        icon: 'shield-check',
        route: '/settings/certificate',
        permission: PERMISSIONS.credentialCompany,
      },
      {
        id: 'integraciones',
        label: 'Integraciones',
        icon: 'webhook',
        children: [
          {
            id: 'api-keys',
            label: 'API keys',
            route: '/settings/api-keys',
            permission: PERMISSIONS.integrationsManage,
            requiresApi: true,
          },
          {
            id: 'webhooks',
            label: 'Webhooks',
            route: '/settings/webhooks',
            permission: PERMISSIONS.integrationsManage,
          },
        ],
      },
      {
        id: 'plan',
        label: 'Plan y facturación',
        icon: 'credit-card',
        route: '/settings/plan',
        permission: PERMISSIONS.companyEdit,
        ownerOnly: true,
      },
    ],
  },
  {
    id: 'security',
    label: 'Security',
    icon: 'shield',
    children: [
      {
        id: 'users',
        label: 'Usuarios',
        icon: 'user-cog',
        route: '/security/users',
        permission: PERMISSIONS.securityManage,
      },
      {
        id: 'roles',
        label: 'Perfiles y permisos',
        icon: 'list-checks',
        route: '/security/roles',
        permission: PERMISSIONS.securityManage,
      },
      {
        id: 'actividad-empresa',
        label: 'Actividad',
        icon: 'history',
        route: '/security/activity',
        permission: PERMISSIONS.viewAudit,
      },
    ],
  },
  {
    id: 'platform',
    label: 'Plataforma',
    icon: 'shield-check',
    children: [
      {
        id: 'plataforma-cuentas',
        label: 'Cuentas',
        icon: 'building-2',
        route: '/platform/accounts',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'plataforma-pagos',
        label: 'Pagos y vouchers',
        icon: 'banknote',
        route: '/platform/payments',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'plataforma-comercial',
        label: 'Planes, cupones y bancos',
        icon: 'settings',
        route: '/platform/commercial',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'plataforma-personalizados',
        label: 'Planes a medida',
        icon: 'package',
        route: '/platform/custom-plans',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'plataforma-permisos',
        label: 'Permisos de plataforma',
        icon: 'key-round',
        route: '/platform/permissions',
        permission: PLATFORM_PERMISSIONS.permissionsManage,
      },
      {
        id: 'plataforma-auditoria',
        label: 'Auditoría y eventos',
        icon: 'history',
        route: '/platform/audit',
        permission: PLATFORM_PERMISSIONS.auditQuery,
      },
    ],
  },
];
