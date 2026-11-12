import { Routes } from '@angular/router';

import { cambioClaveGuard, invitadoGuard } from '../../core/guards/auth.guard';
import { AuthLayoutComponent } from './components/auth-layout/auth-layout.component';

/**
 * Pantallas sin sesión, bajo /auth (las direcciones van en inglés, como en la mayoría de sistemas:
 * /auth/login, /auth/register, /auth/recovery, /auth/change-password). Su título de pestaña sale de
 * `data.title`.
 */
export const authRoutes: Routes = [
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      {
        path: 'login',
        canActivate: [invitadoGuard],
        loadComponent: () =>
          import('./components/login/login.component').then((m) => m.LoginComponent),
        data: { title: 'Iniciar sesión' },
      },
      {
        path: 'register',
        canActivate: [invitadoGuard],
        loadComponent: () =>
          import('./components/register/register.component').then((m) => m.RegisterComponent),
        data: { title: 'Crear cuenta' },
      },
      {
        path: 'recovery',
        canActivate: [invitadoGuard],
        loadComponent: () =>
          import('./components/recovery/recovery.component').then((m) => m.RecoveryComponent),
        data: { title: 'Recuperar contraseña' },
      },
      {
        // Contraseña temporal (la puso un administrador): requiere sesión.
        path: 'change-password',
        canActivate: [cambioClaveGuard],
        loadComponent: () =>
          import('./components/change-password/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
        data: { title: 'Crea tu contraseña' },
      },
    ],
  },
];
