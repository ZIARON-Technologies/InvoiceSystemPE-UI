import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/auth.guard';
import { PERMISSIONS } from '../../core/models/permissions';

const formElement = () =>
  import('./components/company-form/company-form.component').then((m) => m.CompanyFormComponent);

/** Los datos de la empresa activa; el alta vive en la pantalla completa de selección de empresa. */
export const routeCompanies: Routes = [
  {
    path: 'settings/company',
    canActivate: [permissionGuard(PERMISSIONS.companyEdit)],
    loadComponent: formElement,
    data: { mode: 'edit' },
  },
];
