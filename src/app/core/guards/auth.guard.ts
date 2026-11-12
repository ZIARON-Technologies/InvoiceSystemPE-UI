import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, RUTAS_AUTH } from '../services/auth/auth.service';
import { ToastService } from '../services/ui/toast.service';

/**
 * Pantallas con sesión: sin sesión lleva al inicio de sesión y recuerda (en memoria, no en la URL) a
 * dónde se iba, para abrirlo después de entrar.
 */
export const authGuard: CanActivateFn = (_ruta, estado) => {
  const auth = inject(AuthService);
  if (auth.autenticado()) {
    // Con contraseña temporal, lo único que puede hacer es cambiarla.
    return auth.debeCambiarClave() ? inject(Router).createUrlTree([RUTAS_AUTH.cambiarClave]) : true;
  }
  auth.recordarDestino(estado.url);
  return inject(Router).createUrlTree([RUTAS_AUTH.login]);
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
