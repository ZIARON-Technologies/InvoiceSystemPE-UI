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

/** Ventas: emisión, consulta, notas y resúmenes de la empresa activa. */
export const ventasRoutes: Routes = [
  {
    path: 'emitir',
    canActivate: [permisoGuard(PERMISOS.comprobantesEmitir)],
    loadComponent: () =>
      import('./components/emitir/emitir.component').then((m) => m.EmitirComponent),
  },
  {
    path: 'emitir-guia',
    canActivate: [permisoGuard(PERMISOS.comprobantesEmitir)],
    loadComponent: () =>
      import('./components/guia-remision-nueva/guia-remision-nueva.component').then(
        (m) => m.GuiaRemisionNuevaComponent,
      ),
  },
  {
    path: 'guias',
    canActivate: [permisoGuard(PERMISOS.comprobantesVer)],
    loadComponent: () =>
      import('./components/guias-remision/guias-remision.component').then(
        (m) => m.GuiasRemisionComponent,
      ),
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
  {
    path: 'comprobantes/notas-credito',
    canActivate: [permisoGuard(PERMISOS.comprobantesVer)],
    loadComponent: lista,
    data: { tipoDocumento: '07' },
  },
  {
    path: 'comprobantes/notas-debito',
    canActivate: [permisoGuard(PERMISOS.comprobantesVer)],
    loadComponent: lista,
    data: { tipoDocumento: '08' },
  },
  {
    path: 'resumenes',
    canActivate: [permisoGuard(PERMISOS.comprobantesAnular)],
    loadComponent: () => import('./components/lotes/lotes.component').then((m) => m.LotesComponent),
  },
];
