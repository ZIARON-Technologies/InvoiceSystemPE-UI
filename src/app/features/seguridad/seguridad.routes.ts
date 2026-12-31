import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

/**
 * Seguridad de la empresa activa: usuarios y perfiles (permiso seguridad.administrar) y actividad (permiso
 * auditoria.ver, que también puede tener un contador).
 */
export const seguridadRoutes: Routes = [
  {
    path: 'usuarios',
    canActivate: [permisoGuard(PERMISOS.seguridadAdministrar)],
    loadComponent: () =>
      import('./components/usuarios/usuarios.component').then((m) => m.UsuariosComponent),
  },
  {
    path: 'perfiles',
    canActivate: [permisoGuard(PERMISOS.seguridadAdministrar)],
    loadComponent: () =>
      import('./components/perfiles/perfiles.component').then((m) => m.PerfilesComponent),
  },
  {
    path: 'actividad',
    canActivate: [permisoGuard(PERMISOS.auditoriaVer)],
    loadComponent: () =>
      import('./components/actividad-empresa/actividad-empresa.component').then(
        (m) => m.ActividadEmpresaComponent,
      ),
  },
];
