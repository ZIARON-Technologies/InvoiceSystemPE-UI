import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

/** Catálogos de la empresa activa. Productos llega en la Etapa 5. */
export const catalogosRoutes: Routes = [
  {
    path: 'clientes',
    canActivate: [permisoGuard(PERMISOS.clientesVer)],
    loadComponent: () =>
      import('./components/clientes/clientes.component').then((m) => m.ClientesComponent),
  },
  {
    path: 'productos',
    canActivate: [permisoGuard(PERMISOS.productosVer)],
    loadComponent: () =>
      import('../../shared/components/page-placeholder/page-placeholder.component').then(
        (m) => m.PagePlaceholderComponent,
      ),
    data: { etapa: 'Etapa 5' },
  },
];
