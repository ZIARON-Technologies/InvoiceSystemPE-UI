import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/auth.guard';
import { PERMISSIONS } from '../../core/models/permissions';

/** Catálogos de la empresa activa. */
export const routeCatalogs: Routes = [
  {
    path: 'customers',
    canActivate: [permissionGuard(PERMISSIONS.viewCustomers)],
    loadComponent: () =>
      import('./components/customers/customers.component').then((m) => m.CustomersComponent),
  },
  {
    path: 'products',
    canActivate: [permissionGuard(PERMISSIONS.viewProducts)],
    loadComponent: () =>
      import('./components/products/products.component').then((m) => m.ProductsComponent),
  },
];
