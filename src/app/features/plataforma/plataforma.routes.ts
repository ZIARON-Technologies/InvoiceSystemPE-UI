import { Routes } from '@angular/router';

import { permisoPlataformaGuard } from '../../core/guards/auth.guard';
import { PERMISOS_PLATAFORMA } from '../../core/models/permisos';

/** Área de plataforma (personal interno): separada de los permisos de empresa. */
export const plataformaRoutes: Routes = [
  {
    path: 'cuentas',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.pagosConsultar)],
    loadComponent: () =>
      import('./components/cuentas-plataforma/cuentas-plataforma.component').then(
        (m) => m.CuentasPlataformaComponent,
      ),
  },
  {
    path: 'comercial',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.pagosConsultar)],
    loadComponent: () =>
      import('./components/comercial-plataforma/comercial-plataforma.component').then(
        (m) => m.ComercialPlataformaComponent,
      ),
  },
  {
    path: 'planes-a-medida',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.pagosConsultar)],
    loadComponent: () =>
      import('./components/personalizados-plataforma/personalizados-plataforma.component').then(
        (m) => m.PersonalizadosPlataformaComponent,
      ),
  },
  {
    path: 'pagos',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.pagosConsultar)],
    loadComponent: () =>
      import('./components/pagos-plataforma/pagos-plataforma.component').then(
        (m) => m.PagosPlataformaComponent,
      ),
  },
  {
    path: 'permisos',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.permisosAdministrar)],
    loadComponent: () =>
      import('./components/permisos-plataforma/permisos-plataforma.component').then(
        (m) => m.PermisosPlataformaComponent,
      ),
  },
  {
    path: 'auditoria',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.auditoriaConsultar)],
    loadComponent: () =>
      import('./components/auditoria-plataforma/auditoria-plataforma.component').then(
        (m) => m.AuditoriaPlataformaComponent,
      ),
  },
];
