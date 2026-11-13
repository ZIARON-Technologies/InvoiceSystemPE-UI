import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, RUTA_ELEGIR_EMPRESA, RUTAS_AUTH } from '../services/auth/auth.service';
import { ToastService } from '../services/ui/toast.service';

/** Registro de una empresa nueva: se puede abrir aunque aún no se haya elegido empresa. */
export const RUTA_REGISTRAR_EMPRESA = '/empresas/nueva';

/**
 * Pantallas con sesión: sin sesión lleva al inicio de sesión y recuerda (en memoria, no en la URL) a
 * dónde se iba, para abrirlo después de entrar.
 */
export const authGuard: CanActivateFn = (_ruta, estado) => {
  const auth = inject(AuthService);
  if (!auth.autenticado()) {
    auth.recordarDestino(estado.url);
    return inject(Router).createUrlTree([RUTAS_AUTH.login]);
  }
  // Con contraseña temporal, lo único que puede hacer es cambiarla.
  if (auth.debeCambiarClave()) {
    return inject(Router).createUrlTree([RUTAS_AUTH.cambiarClave]);
  }
  // Con varias empresas, primero elige con cuál trabajar (registrar otra sí se puede).
  if (auth.debeElegirEmpresa() && !estado.url.startsWith(RUTA_REGISTRAR_EMPRESA)) {
    auth.recordarDestino(estado.url);
    return inject(Router).createUrlTree([RUTA_ELEGIR_EMPRESA]);
  }
  return true;
};

/** "Elige tu empresa": solo con sesión y si el usuario tiene al menos una empresa. */
export const eleccionEmpresaGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.autenticado()) {
    return inject(Router).createUrlTree([RUTAS_AUTH.login]);
  }
  if (auth.debeCambiarClave()) {
    return inject(Router).createUrlTree([RUTAS_AUTH.cambiarClave]);
  }
  return auth.totalEmpresas() > 0 ? true : inject(Router).createUrlTree(['/inicio']);
};

/** Inicio de sesión, registro y recuperación: con sesión abierta lleva directo al inicio. */
export const invitadoGuard: CanActivateFn = () =>
  inject(AuthService).autenticado() ? inject(Router).createUrlTree(['/inicio']) : true;

/** Cambio de contraseña temporal: solo con sesión y si de verdad la tiene que cambiar. */
export const cambioClaveGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.autenticado()) {
    return inject(Router).createUrlTree([RUTAS_AUTH.login]);
  }
  return auth.debeCambiarClave() ? true : inject(Router).createUrlTree(['/inicio']);
};

/**
 * Pantalla que exige un permiso en la empresa activa (`data: { permiso }` no hace falta: se pasa aquí).
 * Sin el permiso vuelve al inicio con un aviso. La API vuelve a comprobarlo en cada llamada.
 */
export const permisoGuard =
  (permiso: string): CanActivateFn =>
  () => {
    if (inject(AuthService).tienePermiso(permiso)) {
      return true;
    }
    inject(ToastService).mostrar(
      'Tu perfil no tiene acceso a esa opción. Pídeselo al administrador de la empresa.',
      'err',
    );
    return inject(Router).createUrlTree(['/inicio']);
  };
