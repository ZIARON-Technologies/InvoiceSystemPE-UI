import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

/** Seguridad de la empresa activa: usuarios con acceso y perfiles (permiso seguridad.administrar). */
export const seguridadRoutes: Routes = [
  {
    path: '',
    canActivate: [permisoGuard(PERMISOS.seguridadAdministrar)],
    children: [
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./components/usuarios/usuarios.component').then((m) => m.UsuariosComponent),
      },
      {
        path: 'perfiles',
        loadComponent: () =>
          import('./components/perfiles/perfiles.component').then((m) => m.PerfilesComponent),
      },
    ],
  },
];
