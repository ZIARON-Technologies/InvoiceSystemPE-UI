import { PERMISSIONS, PLATFORM_PERMISSIONS } from '../models/permissions';
import { MenuItem } from '../models/ui/menu.model';

import { tx } from '../i18n/tx';
/**
 * Menú lateral (hasta 3 niveles, ver `MenuItem`). Es la única fuente de los textos:
 * el título de cada página y el breadcrumb se arman a partir de aquí (`PageService`).
 * Toda ruta nueva se registra aquí y en el archivo de rutas de su feature, con el mismo permiso.
 */
export const MENU: MenuItem[] = [
  {
    id: 'panel',
    get label() { return tx('core.dashboard'); },
    icon: 'layout-dashboard',
    children: [{ id: 'start', get label() { return tx('layout.start'); }, icon: 'house', route: '/start' }],
  },
  {
    id: 'sales',
    label: 'Ventas',
    icon: 'shopping-cart',
    children: [
      {
        id: 'issue',
        get label() { return tx('common.issueDocument'); },
        icon: 'file-plus-2',
        route: '/sales/issue',
        permission: PERMISSIONS.documentsIssue,
        alternativePermissions: [PERMISSIONS.notesIssue],
      },
      {
        id: 'documents',
        get label() { return tx('sales.documents'); },
        icon: 'files',
        children: [
          {
            id: 'invoices',
            get label() { return tx('core.electronicInvoices'); },
            route: '/sales/documents/invoices',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'receipts',
            get label() { return tx('core.electronicReceipts'); },
            route: '/sales/documents/receipts',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'credit-notes',
            get label() { return tx('common.creditNotes'); },
            route: '/sales/documents/credit-notes',
            permission: PERMISSIONS.viewDocuments,
          },
          {
            id: 'debit-notes',
            get label() { return tx('common.debitNotes'); },
            route: '/sales/documents/debit-notes',
            permission: PERMISSIONS.viewDocuments,
          },
        ],
      },
      {
        id: 'despatch-advices',
        get label() { return tx('core.despatchAdvices'); },
        icon: 'truck',
        children: [
          {
            id: 'new-despatch-advice',
            get label() { return tx('common.issueDespatchAdvice'); },
            route: '/sales/issue-despatch-advice',
            permission: PERMISSIONS.issueDespatchAdvices,
          },
          {
            id: 'despatch-advices',
            get label() { return tx('core.issuedDespatchAdvices'); },
            route: '/sales/despatch-advices',
            permission: PERMISSIONS.viewDespatchAdvices,
          },
        ],
      },
      {
        id: 'summaries',
        get label() { return tx('common.summariesVoidings'); },
        icon: 'archive',
        route: '/sales/summaries',
        permission: PERMISSIONS.documentsVoid,
      },
    ],
  },
  {
    id: 'catalogs',
    get label() { return tx('core.catalogs'); },
    icon: 'book-open',
    children: [
      {
        id: 'customers',
        get label() { return tx('layout.customers'); },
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
    get label() { return tx('core.reports'); },
    icon: 'chart-column',
    children: [
      {
        id: 'sales-period',
        get label() { return tx('core.salesPeriod'); },
        icon: 'chart-column',
        route: '/reports/sales',
        permission: PERMISSIONS.viewReports,
      },
    ],
  },
  {
    id: 'settings',
    get label() { return tx('core.settings'); },
    icon: 'settings',
    children: [
      {
        id: 'guided-setup',
        get label() { return tx('common.initialSetup'); },
        icon: 'list-checks',
        route: '/settings/guided-setup',
        permission: PERMISSIONS.companyEdit,
        hideConfigured: true,
      },
      {
        id: 'company',
        get label() { return tx('common.companyDetails'); },
        icon: 'building-2',
        route: '/settings/company',
        permission: PERMISSIONS.companyEdit,
      },
      {
        id: 'series',
        get label() { return tx('common.seriesNumbering'); },
        icon: 'list-ordered',
        route: '/settings/series',
        permission: PERMISSIONS.companyEdit,
      },
      {
        id: 'certificate',
        get label() { return tx('common.digitalCertificate'); },
        icon: 'shield-check',
        route: '/settings/certificate',
        permission: PERMISSIONS.credentialCompany,
      },
      {
        id: 'integrations',
        label: 'Integraciones',
        icon: 'webhook',
        children: [
          {
            id: 'api-keys',
            get label() { return tx('common.apiKeys'); },
            route: '/settings/api-keys',
            permission: PERMISSIONS.integrationsManage,
            requiresApi: true,
          },
          {
            id: 'webhooks',
            get label() { return tx('common.webhooks'); },
            route: '/settings/webhooks',
            permission: PERMISSIONS.integrationsManage,
          },
        ],
      },
      {
        id: 'plan',
        get label() { return tx('core.planBilling'); },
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
        get label() { return tx('common.users'); },
        icon: 'user-cog',
        route: '/security/users',
        permission: PERMISSIONS.securityManage,
      },
      {
        id: 'roles',
        get label() { return tx('core.rolesPermissions'); },
        icon: 'list-checks',
        route: '/security/roles',
        permission: PERMISSIONS.securityManage,
      },
      {
        id: 'company-activity',
        label: 'Actividad',
        icon: 'history',
        route: '/security/activity',
        permission: PERMISSIONS.viewAudit,
      },
    ],
  },
  {
    id: 'platform',
    get label() { return tx('core.platform'); },
    icon: 'shield-check',
    children: [
      {
        id: 'platform-accounts',
        get label() { return tx('platform.accounts'); },
        icon: 'building-2',
        route: '/platform/accounts',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'platform-payments',
        get label() { return tx('core.paymentsVouchers'); },
        icon: 'banknote',
        route: '/platform/payments',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'commercial-platform',
        get label() { return tx('core.plansCouponsBanks'); },
        icon: 'settings',
        route: '/platform/commercial',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'platform-custom-plans',
        get label() { return tx('core.customPlans'); },
        icon: 'package',
        route: '/platform/custom-plans',
        permission: PLATFORM_PERMISSIONS.paymentsQuery,
      },
      {
        id: 'platform-permissions',
        get label() { return tx('core.platformPermissions'); },
        icon: 'key-round',
        route: '/platform/permissions',
        permission: PLATFORM_PERMISSIONS.permissionsManage,
      },
      {
        id: 'platform-audit',
        get label() { return tx('core.auditEvents'); },
        icon: 'history',
        route: '/platform/audit',
        permission: PLATFORM_PERMISSIONS.auditQuery,
      },
    ],
  },
];
