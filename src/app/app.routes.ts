import { Routes } from '@angular/router';

import { authGuard, permisoGuard } from './core/guards/auth.guard';
import { PERMISOS } from './core/models/permisos';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

/** Pantalla aún no construida; `etapa` es la del plan en la que llega. Exige el mismo permiso que el menú. */
const pendiente = (etapa: string, permiso: string) => ({
  canActivate: [permisoGuard(permiso)],
  loadComponent: () =>
    import('./shared/components/page-placeholder/page-placeholder.component').then(
      (m) => m.PagePlaceholderComponent,
    ),
  data: { etapa },
});

/**
 * Rutas de la app. Toda ruta nueva se registra también en el menú (core/config/menu.config.ts),
 * de donde salen el título de la página y el breadcrumb.
 * Todo lo que cuelga del layout principal exige sesión (authGuard) y cada pantalla, el permiso de
 * su opción del menú (permisoGuard).
 */
export const routes: Routes = [
  {
    // Pantallas sin sesión: /auth/login, /auth/register, /auth/recovery
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  // Direcciones anteriores
  { path: 'login', redirectTo: 'auth/login' },
  { path: 'recuperar-clave', redirectTo: 'auth/recovery' },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.dashboardRoutes),
      },
      {
        path: 'perfil',
        loadChildren: () => import('./features/perfil/perfil.routes').then((m) => m.perfilRoutes),
      },
      {
        path: '',
        loadChildren: () =>
          import('./features/empresas/empresas.routes').then((m) => m.empresasRoutes),
      },
      {
        path: 'ventas',
        children: [
          { path: 'emitir', ...pendiente('Etapa 5', PERMISOS.comprobantesEmitir) },
          { path: 'comprobantes/facturas', ...pendiente('Etapa 5', PERMISOS.comprobantesVer) },
          { path: 'comprobantes/boletas', ...pendiente('Etapa 5', PERMISOS.comprobantesVer) },
          { path: 'comprobantes/notas-credito', ...pendiente('Etapa 5', PERMISOS.comprobantesVer) },
          { path: 'comprobantes/notas-debito', ...pendiente('Etapa 5', PERMISOS.comprobantesVer) },
          { path: 'resumenes', ...pendiente('Etapa 5', PERMISOS.comprobantesAnular) },
        ],
      },
      {
        path: 'catalogos',
        loadChildren: () =>
          import('./features/catalogos/catalogos.routes').then((m) => m.catalogosRoutes),
      },
      {
        path: 'reportes',
        children: [
          { path: 'ventas', ...pendiente('Etapa 5', PERMISOS.reportesVer) },
          { path: 'registro-ventas', ...pendiente('Etapa 5', PERMISOS.reportesVer) },
        ],
      },
      {
        path: 'configuracion',
        children: [
          {
            path: 'series',
            canActivate: [permisoGuard(PERMISOS.empresaEditar)],
            loadComponent: () => import('./features/series/components/series/series.component').then((m) => m.SeriesComponent),
          },
          { path: 'certificado', ...pendiente('Etapa 2', PERMISOS.empresaEditar) },
          { path: 'plan', ...pendiente('Etapa 6', PERMISOS.empresaEditar) },
        ],
      },
      {
        path: 'seguridad',
        loadChildren: () =>
          import('./features/seguridad/seguridad.routes').then((m) => m.seguridadRoutes),
      },
      {
        path: '**',
        loadComponent: () =>
          import('./features/errores/components/no-encontrado/no-encontrado.component').then(
            (m) => m.NoEncontradoComponent,
          ),
        data: { title: 'Página no encontrada' },
      },
    ],
  },
];
