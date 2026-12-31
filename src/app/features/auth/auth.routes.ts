import { Routes } from '@angular/router';

import { passwordChangeGuard, invitedGuard, secondFactorGuard } from '../../core/guards/auth.guard';
import { AuthLayoutComponent } from './components/auth-layout/auth-layout.component';

import { tx } from '../../core/i18n/tx';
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
        data: { title: tx('auth.sign2') },
      },
      {
        path: 'register',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/register/register.component').then((m) => m.RegisterComponent),
        data: { title: tx('common.createAccount') },
      },
      {
        path: 'recovery',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/recovery/recovery.component').then((m) => m.RecoveryComponent),
        data: { title: tx('auth.recoverPassword2') },
      },
      {
        path: 'two-factor',
        canActivate: [secondFactorGuard],
        loadComponent: () =>
          import('./components/two-factor/two-factor.component').then((m) => m.TwoFactorComponent),
        data: { title: tx('common.twoStepVerification') },
      },
      {
        path: 'confirm-email',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/confirm-email/confirm-email.component').then(
            (m) => m.ConfirmEmailComponent,
          ),
        data: { title: tx('auth.confirmEmail') },
      },
      {
        path: 'reset-password',
        canActivate: [invitedGuard],
        loadComponent: () =>
          import('./components/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
        data: { title: tx('auth.resetPassword') },
      },
      {
        // Contraseña temporal (la puso un administrador): requiere sesión.
        path: 'change-password',
        canActivate: [passwordChangeGuard],
        loadComponent: () =>
          import('./components/change-password/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
        data: { title: tx('auth.createPassword') },
      },
    ],
  },
];
