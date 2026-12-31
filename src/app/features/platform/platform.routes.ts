import { Routes } from '@angular/router';

import { platformPermissionGuard } from '../../core/guards/auth.guard';
import { PLATFORM_PERMISSIONS } from '../../core/models/permissions';

/** Área de plataforma (personal interno): separada de los permisos de empresa. */
export const routePlatform: Routes = [
  {
    path: 'accounts',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.paymentsQuery)],
    loadComponent: () =>
      import('./components/platform-accounts/platform-accounts.component').then(
        (m) => m.PlatformAccountsComponent,
      ),
  },
  {
    path: 'commercial',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.paymentsQuery)],
    loadComponent: () =>
      import('./components/platform-commercial/platform-commercial.component').then(
        (m) => m.PlatformCommercialComponent,
      ),
  },
  {
    path: 'custom-plans',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.paymentsQuery)],
    loadComponent: () =>
      import('./components/platform-custom-plans/platform-custom-plans.component').then(
        (m) => m.PlatformCustomPlansComponent,
      ),
  },
  {
    path: 'payments',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.paymentsQuery)],
    loadComponent: () =>
      import('./components/platform-payments/platform-payments.component').then(
        (m) => m.PlatformPaymentsComponent,
      ),
  },
  {
    path: 'permissions',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.permissionsManage)],
    loadComponent: () =>
      import('./components/platform-permissions/platform-permissions.component').then(
        (m) => m.PlatformPermissionsComponent,
      ),
  },
  {
    path: 'audit',
    canActivate: [platformPermissionGuard(PLATFORM_PERMISSIONS.auditQuery)],
    loadComponent: () =>
      import('./components/platform-audit/platform-audit.component').then(
        (m) => m.PlatformAuditComponent,
      ),
  },
];
