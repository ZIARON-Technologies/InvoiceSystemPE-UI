import { Routes } from '@angular/router';

import {
  publicApiGuard,
  authGuard,
  companyChoiceGuard,
  permissionGuard,
} from './core/guards/auth.guard';
import { PERMISSIONS } from './core/models/permissions';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

import { tx } from './core/i18n/tx';
/**
 * Rutas de la app. Toda ruta nueva se registra también en el menú (core/config/menu.config.ts),
 * de donde salen el título de la página y el breadcrumb.
 * Todo lo que cuelga del layout principal exige sesión (authGuard) y cada pantalla, el permiso de
 * su opción del menú (permisoGuard).
 */
export const routes: Routes = [
  {
    path: 'electronic-invoicing',
    loadComponent: () =>
      import('./features/public/components/billing-landing/billing-landing.component').then(
        (m) => m.BillingLandingComponent,
      ),
    data: { title: tx('app.invoicesystemElectronicInvoicing') },
  },
  {
    path: 'shared-documents/:token',
    loadComponent: () =>
      import('./features/sales/components/shared-document/shared-document.component').then(
        (m) => m.SharedDocumentComponent,
      ),
    data: { title: tx('app.sharedElectronicDocument') },
  },
  {
    // Pantallas sin sesión: /auth/login, /auth/register, /auth/recovery
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  // Direcciones anteriores
  { path: 'login', redirectTo: 'auth/login' },
  { path: 'recover-password', redirectTo: 'auth/recovery' },
  { path: 'companies/new', redirectTo: 'choose-company/new', pathMatch: 'full' },
  {
    path: 'choose-company/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/companies/components/setup-wizard/setup-wizard.component').then(
        (m) => m.SetupWizardComponent,
      ),
    data: { title: tx('common.registerCompany'), canCancel: true },
  },
  {
    // A pantalla completa, sin menú: tras iniciar sesión (si tiene varias empresas) y al cambiar de empresa.
    path: 'choose-company',
    canActivate: [companyChoiceGuard],
    loadComponent: () =>
      import('./features/companies/components/choose-company/choose-company.component').then(
        (m) => m.ChooseCompanyComponent,
      ),
    data: { title: tx('app.chooseCompany') },
  },
  {
    // Asistente de inicio: la empresa es obligatoria (no se muestra el panel hasta tenerla); series y certificado no.
    path: 'welcome/company',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/companies/components/setup-wizard/setup-wizard.component').then(
        (m) => m.SetupWizardComponent,
      ),
    data: { title: tx('app.registerFirstCompany') },
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'start' },
      {
        path: 'start',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.dashboardRoutes),
      },
      {
        path: 'my-profile',
        loadChildren: () => import('./features/my-profile/my-profile.routes').then((m) => m.routeRole),
      },
      {
        path: '',
        loadChildren: () =>
          import('./features/companies/companies.routes').then((m) => m.routeCompanies),
      },
      {
        path: 'sales',
        loadChildren: () => import('./features/sales/sales.routes').then((m) => m.routeSales),
      },
      {
        path: 'catalogs',
        loadChildren: () =>
          import('./features/catalogs/catalogs.routes').then((m) => m.routeCatalogs),
      },
      {
        path: 'reports',
        children: [
          {
            path: 'sales',
            canActivate: [permissionGuard(PERMISSIONS.viewReports)],
            loadComponent: () =>
              import('./features/reports/components/sales/sales-report.component').then(
                (m) => m.SalesReportComponent,
              ),
          },
        ],
      },
      {
        path: 'settings',
        children: [
          {
            path: 'series',
            canActivate: [permissionGuard(PERMISSIONS.companyEdit)],
            loadComponent: () =>
              import('./features/series/components/series/series.component').then(
                (m) => m.SeriesComponent,
              ),
          },
          {
            path: 'certificate',
            canActivate: [permissionGuard(PERMISSIONS.credentialCompany)],
            loadComponent: () =>
              import('./features/companies/components/certificate/certificate.component').then(
                (m) => m.CertificateComponent,
              ),
          },
          {
            path: 'guided-setup',
            canActivate: [permissionGuard(PERMISSIONS.companyEdit)],
            loadComponent: () =>
              import('./features/companies/components/guided-settings/guided-settings.component').then(
                (m) => m.GuidedSettingsComponent,
              ),
          },
          {
            path: 'api-keys',
            canActivate: [permissionGuard(PERMISSIONS.integrationsManage), publicApiGuard],
            loadComponent: () =>
              import('./features/integrations/components/api-keys/api-keys.component').then(
                (m) => m.ApiKeysComponent,
              ),
          },
          {
            path: 'webhooks',
            canActivate: [permissionGuard(PERMISSIONS.integrationsManage)],
            loadComponent: () =>
              import('./features/integrations/components/webhooks/webhooks.component').then(
                (m) => m.WebhooksComponent,
              ),
          },
          {
            path: 'plan',
            canActivate: [permissionGuard(PERMISSIONS.companyEdit)],
            loadComponent: () =>
              import('./features/subscriptions/components/plan/plan.component').then(
                (m) => m.PlanComponent,
              ),
          },
        ],
      },
      {
        path: 'security',
        loadChildren: () =>
          import('./features/security/security.routes').then((m) => m.routeSecurity),
      },
      {
        path: 'platform',
        loadChildren: () =>
          import('./features/platform/platform.routes').then((m) => m.routePlatform),
      },
      {
        path: '**',
        loadComponent: () =>
          import('./features/errors/components/not-found/not-found.component').then(
            (m) => m.NotFoundComponent,
          ),
        data: { title: tx('app.pageNotFound') },
      },
    ],
  },
];
