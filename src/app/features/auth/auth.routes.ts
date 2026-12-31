import { Routes } from '@angular/router';

import { passwordChangeGuard, invitedGuard, secondFactorGuard } from '../../core/guards/auth.guard';
import { AuthLayoutComponent } from './components/auth-layout/auth-layout.component';

/**
 * Pantallas sin sesión, bajo /auth (las direcciones van en inglés, como en la mayoría de sistemas:
 * /auth/login, /auth/register, /auth/recovery, /auth/two-factor, /auth/change-password). Su título de pestaña sale de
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
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/login/login.component').then((m) => m.LoginComponent),
        data: { title: 'Iniciar sesión' },
      },
      {
        path: 'register',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/register/register.component').then((m) => m.RegisterComponent),
        data: { title: 'Crear cuenta' },
      },
      {
        path: 'recovery',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/recovery/recovery.component').then((m) => m.RecoveryComponent),
        data: { title: 'Recuperar contraseña' },
      },
      {
        path: 'two-factor',
        canActivate: [secondFactorGuard],
        loadComponent: () =>
          import('./components/two-factor/two-factor.component').then((m) => m.TwoFactorComponent),
        data: { title: 'Verificación en dos pasos' },
      },
      {
        path: 'confirm-email',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/confirm-email/confirm-email.component').then(
            (m) => m.ConfirmEmailComponent,
          ),
        data: { title: 'Confirmar correo' },
      },
      {
        path: 'reset-password',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
        data: { title: 'Restablecer contraseña' },
      },
      {
        // Contraseña temporal (la puso un administrador): requiere sesión.
        path: 'change-password',
        canActivate: [passwordChangeGuard],
        loadComponent: () =>
          import('./components/change-password/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
        data: { title: 'Crea tu contraseña' },
      },
    ],
  },
];
