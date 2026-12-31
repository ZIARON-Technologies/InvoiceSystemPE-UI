import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

const lista = () =>
  import('./components/comprobantes/comprobantes.component').then((m) => m.ComprobantesComponent);

/** Ventas: emisión, consulta, notas y resúmenes de la empresa activa. */
export const ventasRoutes: Routes = [
  {
    path: 'emitir',
    canActivate: [permisoGuard(PERMISOS.comprobantesEmitir, PERMISOS.notasEmitir)],
    loadComponent: () =>
      import('./components/emitir/emitir.component').then((m) => m.EmitirComponent),
  },
  {
    path: 'emitir-guia',
    canActivate: [permisoGuard(PERMISOS.guiasEmitir)],
    loadComponent: () =>
      import('./components/guia-remision-nueva/guia-remision-nueva.component').then(
        (m) => m.GuiaRemisionNuevaComponent,
      ),
  },
  {
    path: 'guias',
    canActivate: [permisoGuard(PERMISOS.guiasVer)],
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
