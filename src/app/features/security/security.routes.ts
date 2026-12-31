import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/auth.guard';
import { PERMISSIONS } from '../../core/models/permissions';

/**
 * Seguridad de la empresa activa: usuarios y perfiles (permiso seguridad.administrar) y actividad (permiso
 * auditoria.ver, que también puede tener un contador).
 */
export const routeSecurity: Routes = [
  {
    path: 'users',
    canActivate: [permissionGuard(PERMISSIONS.securityManage)],
    loadComponent: () =>
      import('./components/users/users.component').then((m) => m.UsersComponent),
  },
  {
    path: 'roles',
    canActivate: [permissionGuard(PERMISSIONS.securityManage)],
    loadComponent: () =>
      import('./components/roles/roles.component').then((m) => m.RolesComponent),
  },
  {
    path: 'activity',
    canActivate: [permissionGuard(PERMISSIONS.viewAudit)],
    loadComponent: () =>
      import('./components/company-activity/company-activity.component').then(
        (m) => m.CompanyActivityComponent,
      ),
  },
];
