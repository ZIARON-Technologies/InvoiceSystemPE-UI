import { Routes } from '@angular/router';

import { permisoPlataformaGuard } from '../../core/guards/auth.guard';
import { PERMISOS_PLATAFORMA } from '../../core/models/permisos';

/** Área de plataforma (personal interno): separada de los permisos de empresa. */
export const plataformaRoutes: Routes = [
  {
    path: 'pagos',
    canActivate: [permisoPlataformaGuard(PERMISOS_PLATAFORMA.pagosConsultar)],
    loadComponent: () =>
      import('./components/pagos-plataforma/pagos-plataforma.component').then(
        (m) => m.PagosPlataformaComponent,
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
