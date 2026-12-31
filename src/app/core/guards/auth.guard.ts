import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, PATH_CHOOSE_COMPANY, AUTH_PATHS } from '../services/auth/auth.service';
import { ToastService } from '../services/ui/toast.service';
import { PlanCapacitiesService } from '../services/subscription/plan-capacities.service';
import { PlatformAccessService } from '../services/platform/platform-access.service';

import { tx } from '../i18n/tx';
/** Registro de una empresa nueva: se puede abrir aunque aún no se haya elegido empresa. */
export const PATH_REGISTER_COMPANY = '/choose-company/new';
/** Primera empresa obligatoria: pantalla completa, sin el panel de operación. */
export const FIRST_COMPANY_PATH = '/welcome/company';

/**
 * Pantallas con sesión: sin sesión lleva al inicio de sesión y recuerda (en memoria, no en la URL) a
 * dónde se iba, para abrirlo después de entrar.
 */
export const authGuard: CanActivateFn = (_path, status) => {
  const auth = inject(AuthService);
  if (!auth.authenticated()) {
    auth.rememberDestination(status.url);
    return inject(Router).createUrlTree([AUTH_PATHS.login]);
  }
  // Con contraseña temporal, lo único que puede hacer es cambiarla.
  if (auth.mustChangePassword()) {
    return inject(Router).createUrlTree([AUTH_PATHS.changePassword]);
  }
  // Una cuenta sin empresas no puede abrir el panel ni registrar comprobantes todavía.
  if (auth.companiesTotal() === 0 && !status.url.startsWith(FIRST_COMPANY_PATH)) {
    return inject(Router).createUrlTree([FIRST_COMPANY_PATH]);
  }
  // Con varias empresas, primero elige con cuál trabajar (registrar otra sí se puede).
  if (auth.mustChooseCompany() && !status.url.startsWith(PATH_REGISTER_COMPANY)) {
    auth.rememberDestination(status.url);
    return inject(Router).createUrlTree([PATH_CHOOSE_COMPANY]);
  }
  return true;
};

/** "Elige tu empresa": solo con sesión y si el usuario tiene al menos una empresa. */
export const companyChoiceGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.authenticated()) {
    return inject(Router).createUrlTree([AUTH_PATHS.login]);
  }
  if (auth.mustChangePassword()) {
    return inject(Router).createUrlTree([AUTH_PATHS.changePassword]);
  }
  return auth.companiesTotal() > 0 ? true : inject(Router).createUrlTree([FIRST_COMPANY_PATH]);
};

/** Inicio de sesión, registro y recuperación: con sesión abierta lleva directo al inicio. */
export const invitedGuard: CanActivateFn = () =>
  inject(AuthService).authenticated() ? inject(Router).createUrlTree(['/start']) : true;

/** Segundo paso del inicio de sesión: solo si la contraseña ya se validó y hay un desafío pendiente. */
export const secondFactorGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (auth.authenticated()) {
    return inject(Router).createUrlTree(['/start']);
  }
  return auth.pendingSecondFactor() ? true : inject(Router).createUrlTree([AUTH_PATHS.login]);
};

/** Cambio de contraseña temporal: solo con sesión y si de verdad la tiene que cambiar. */
export const passwordChangeGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.authenticated()) {
    return inject(Router).createUrlTree([AUTH_PATHS.login]);
  }
  return auth.mustChangePassword() ? true : inject(Router).createUrlTree(['/start']);
};

/**
 * Pantalla que exige un permiso en la empresa activa (`data: { permiso }` no hace falta: se pasa aquí).
 * Sin el permiso vuelve al inicio con un aviso. La API vuelve a comprobarlo en cada llamada.
 */
/** Exige al menos uno de los permisos indicados en la empresa activa. */
export const permissionGuard =
  (...permissions: string[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    if (permissions.some((permission) => auth.hasPermission(permission))) {
      return true;
    }
    inject(ToastService).show(
      tx('core.roleDoesNotHaveAccess'),
      'err',
    );
    return inject(Router).createUrlTree(['/start']);
  };

/**
 * Pantallas de plataforma: solo con el permiso de plataforma vigente (consultado a la API). No reemplaza la
 * comprobación del servidor, que además exige confirmar la identidad con MFA.
 */
export const platformPermissionGuard =
  (permission: string): CanActivateFn =>
  async () => {
    if (await inject(PlatformAccessService).has(permission)) {
      return true;
    }
    inject(ToastService).show(tx('core.doNotHaveAccessPlatform'), 'err');
    return inject(Router).createUrlTree(['/start']);
  };

/** La API pública se habilita únicamente para planes que la incluyen. */
export const publicApiGuard: CanActivateFn = async () => {
  const capacities = inject(PlanCapacitiesService);
  if (await capacities.canUseApi()) {
    return true;
  }
  inject(ToastService).show(
    tx('core.currentPlanDoesNotInclude'),
    'info',
  );
  return inject(Router).createUrlTree(['/settings/plan']);
};
