import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, RUTA_ELEGIR_EMPRESA, RUTAS_AUTH } from '../services/auth/auth.service';
import { ToastService } from '../services/ui/toast.service';
import { CapacidadesPlanService } from '../services/suscripcion/capacidades-plan.service';
import { AccesoPlataformaService } from '../services/plataforma/acceso-plataforma.service';

/** Registro de una empresa nueva: se puede abrir aunque aún no se haya elegido empresa. */
export const RUTA_REGISTRAR_EMPRESA = '/elegir-empresa/nueva';
/** Primera empresa obligatoria: pantalla completa, sin el panel de operación. */
export const RUTA_PRIMERA_EMPRESA = '/bienvenida/empresa';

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
  // Una cuenta sin empresas no puede abrir el panel ni registrar comprobantes todavía.
  if (auth.totalEmpresas() === 0 && !estado.url.startsWith(RUTA_PRIMERA_EMPRESA)) {
    return inject(Router).createUrlTree([RUTA_PRIMERA_EMPRESA]);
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
  return auth.totalEmpresas() > 0 ? true : inject(Router).createUrlTree([RUTA_PRIMERA_EMPRESA]);
};

/** Inicio de sesión, registro y recuperación: con sesión abierta lleva directo al inicio. */
export const invitadoGuard: CanActivateFn = () =>
  inject(AuthService).autenticado() ? inject(Router).createUrlTree(['/inicio']) : true;

/** Segundo paso del inicio de sesión: solo si la contraseña ya se validó y hay un desafío pendiente. */
export const segundoFactorGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (auth.autenticado()) {
    return inject(Router).createUrlTree(['/inicio']);
  }
  return auth.segundoFactorPendiente() ? true : inject(Router).createUrlTree([RUTAS_AUTH.login]);
};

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
/** Exige al menos uno de los permisos indicados en la empresa activa. */
export const permisoGuard =
  (...permisos: string[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    if (permisos.some((permiso) => auth.tienePermiso(permiso))) {
      return true;
    }
    inject(ToastService).mostrar(
      'Tu perfil no tiene acceso a esa opción. Pídeselo al administrador de la empresa.',
      'err',
    );
    return inject(Router).createUrlTree(['/inicio']);
  };

/**
 * Pantallas de plataforma: solo con el permiso de plataforma vigente (consultado a la API). No reemplaza la
 * comprobación del servidor, que además exige confirmar la identidad con MFA.
 */
export const permisoPlataformaGuard =
  (permiso: string): CanActivateFn =>
  async () => {
    if (await inject(AccesoPlataformaService).tiene(permiso)) {
      return true;
    }
    inject(ToastService).mostrar('No tienes acceso a esa opción de plataforma.', 'err');
    return inject(Router).createUrlTree(['/inicio']);
  };

/** La API pública se habilita únicamente para planes que la incluyen. */
export const apiPublicaGuard: CanActivateFn = async () => {
  const capacidades = inject(CapacidadesPlanService);
  if (await capacidades.puedeUsarApi()) {
    return true;
  }
  inject(ToastService).mostrar(
    'Tu plan actual no incluye integraciones por API pública. Puedes revisar las opciones disponibles.',
    'info',
  );
  return inject(Router).createUrlTree(['/configuracion/plan']);
};
