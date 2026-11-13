import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

/** Pantalla aún no construida; `etapa` es la del plan en la que llega. */
const pendiente = (etapa: string, permiso: string) => ({
  canActivate: [permisoGuard(permiso)],
  loadComponent: () =>
    import('../../shared/components/page-placeholder/page-placeholder.component').then(
      (m) => m.PagePlaceholderComponent,
    ),
  data: { etapa },
});

const lista = () =>
  import('./components/comprobantes/comprobantes.component').then((m) => m.ComprobantesComponent);

/** Ventas: emitir y consultar comprobantes. Notas y resúmenes llegan en la Etapa 3. */
export const ventasRoutes: Routes = [
  {
    path: 'emitir',
    canActivate: [permisoGuard(PERMISOS.comprobantesEmitir)],
    loadComponent: () =>
      import('./components/emitir/emitir.component').then((m) => m.EmitirComponent),
  },
  {
    path: 'comprobantes/facturas',
    canActivate: [permisoGuard(PERMISOS.comprobantesVer)],
    loadComponent: lista,
    data: { tipoDocumento: '01' },
  },
  {
    path: 'comprobantes/boletas',
    canActivate: [permisoGuard(PERMISOS.comprobantesVer)],
    loadComponent: lista,
    data: { tipoDocumento: '03' },
  },
  { path: 'comprobantes/notas-credito', ...pendiente('Etapa 3', PERMISOS.comprobantesVer) },
  { path: 'comprobantes/notas-debito', ...pendiente('Etapa 3', PERMISOS.comprobantesVer) },
  { path: 'resumenes', ...pendiente('Etapa 3', PERMISOS.comprobantesAnular) },
];
