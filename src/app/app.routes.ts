import { Routes } from '@angular/router';

import {
  apiPublicaGuard,
  authGuard,
  eleccionEmpresaGuard,
  permisoGuard,
} from './core/guards/auth.guard';
import { PERMISOS } from './core/models/permisos';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

/**
 * Rutas de la app. Toda ruta nueva se registra también en el menú (core/config/menu.config.ts),
 * de donde salen el título de la página y el breadcrumb.
 * Todo lo que cuelga del layout principal exige sesión (authGuard) y cada pantalla, el permiso de
 * su opción del menú (permisoGuard).
 */
export const routes: Routes = [
  {
    path: 'facturacion-electronica',
    loadComponent: () =>
      import('./features/publico/components/landing-facturacion/landing-facturacion.component').then(
        (m) => m.LandingFacturacionComponent,
      ),
    data: { title: 'InvoiceSystem · Facturación electrónica' },
  },
  {
    path: 'comprobantes-compartidos/:token',
    loadComponent: () =>
      import('./features/ventas/components/comprobante-compartido/comprobante-compartido.component').then(
        (m) => m.ComprobanteCompartidoComponent,
      ),
    data: { title: 'Comprobante electrónico compartido' },
  },
  {
    // Pantallas sin sesión: /auth/login, /auth/register, /auth/recovery
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  // Direcciones anteriores
  { path: 'login', redirectTo: 'auth/login' },
  { path: 'recuperar-clave', redirectTo: 'auth/recovery' },
  { path: 'empresas/nueva', redirectTo: 'elegir-empresa/nueva', pathMatch: 'full' },
  {
    path: 'elegir-empresa/nueva',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/empresas/components/asistente-inicio/asistente-inicio.component').then(
        (m) => m.AsistenteInicioComponent,
      ),
    data: { title: 'Registrar empresa', puedeCancelar: true },
  },
  {
    // A pantalla completa, sin menú: tras iniciar sesión (si tiene varias empresas) y al cambiar de empresa.
    path: 'elegir-empresa',
    canActivate: [eleccionEmpresaGuard],
    loadComponent: () =>
      import('./features/empresas/components/elegir-empresa/elegir-empresa.component').then(
        (m) => m.ElegirEmpresaComponent,
      ),
    data: { title: 'Elige tu empresa' },
  },
  {
    // Asistente de inicio: la empresa es obligatoria (no se muestra el panel hasta tenerla); series y certificado no.
    path: 'bienvenida/empresa',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/empresas/components/asistente-inicio/asistente-inicio.component').then(
        (m) => m.AsistenteInicioComponent,
      ),
    data: { title: 'Registra tu primera empresa' },
  },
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
        loadChildren: () => import('./features/ventas/ventas.routes').then((m) => m.ventasRoutes),
      },
      {
        path: 'catalogos',
        loadChildren: () =>
          import('./features/catalogos/catalogos.routes').then((m) => m.catalogosRoutes),
      },
      {
        path: 'reportes',
        children: [
          {
            path: 'ventas',
            canActivate: [permisoGuard(PERMISOS.reportesVer)],
            loadComponent: () =>
              import('./features/reportes/components/ventas/reporte-ventas.component').then(
                (m) => m.ReporteVentasComponent,
              ),
          },
        ],
      },
      {
        path: 'configuracion',
        children: [
          {
            path: 'series',
            canActivate: [permisoGuard(PERMISOS.empresaEditar)],
            loadComponent: () =>
              import('./features/series/components/series/series.component').then(
                (m) => m.SeriesComponent,
              ),
          },
          {
            path: 'certificado',
            canActivate: [permisoGuard(PERMISOS.empresaCredenciales)],
            loadComponent: () =>
              import('./features/empresas/components/certificado/certificado.component').then(
                (m) => m.CertificadoComponent,
              ),
          },
          {
            path: 'inicio-guiado',
            canActivate: [permisoGuard(PERMISOS.empresaEditar)],
            loadComponent: () =>
              import('./features/empresas/components/configuracion-guiada/configuracion-guiada.component').then(
                (m) => m.ConfiguracionGuiadaComponent,
              ),
          },
          {
            path: 'api-keys',
            canActivate: [permisoGuard(PERMISOS.integracionesAdministrar), apiPublicaGuard],
            loadComponent: () =>
              import('./features/integraciones/components/api-keys/api-keys.component').then(
                (m) => m.ApiKeysComponent,
              ),
          },
          {
            path: 'webhooks',
            canActivate: [permisoGuard(PERMISOS.integracionesAdministrar)],
            loadComponent: () =>
              import('./features/integraciones/components/webhooks/webhooks.component').then(
                (m) => m.WebhooksComponent,
              ),
          },
          {
            path: 'plan',
            canActivate: [permisoGuard(PERMISOS.empresaEditar)],
            loadComponent: () =>
              import('./features/suscripciones/components/plan/plan.component').then(
                (m) => m.PlanComponent,
              ),
          },
        ],
      },
      {
        path: 'seguridad',
        loadChildren: () =>
          import('./features/seguridad/seguridad.routes').then((m) => m.seguridadRoutes),
      },
      {
        path: 'plataforma',
        loadChildren: () =>
          import('./features/plataforma/plataforma.routes').then((m) => m.plataformaRoutes),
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
