import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, shareReplay, tap } from 'rxjs';

import { Credenciales, DatosRegistro, Sesion } from '../../models/sesion.model';
import { AuthApi } from './auth.api';

/** Por qué se llegó al inicio de sesión (se muestra como aviso). */
export type MotivoSalida = 'salida' | 'vencida';

/** Rutas de las pantallas sin sesión. */
export const RUTAS_AUTH = {
  login: '/auth/login',
  registro: '/auth/register',
  recuperar: '/auth/recovery',
  /** Cambio obligatorio de la contraseña temporal. */
  cambiarClave: '/auth/change-password',
} as const;

/**
 * Sesión del usuario. El access token queda SOLO en memoria (nunca en localStorage): al recargar la página
 * se pide uno nuevo con `restaurar()`, que la API resuelve con la cookie HttpOnly.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);

  private readonly sesion = signal<Sesion | null>(null);
  /** Renovación en curso: si varias peticiones reciben 401 a la vez, se renueva una sola vez. */
  private renovacion$: Observable<Sesion> | null = null;

  /**
   * Avisos para la pantalla de inicio de sesión, guardados en memoria (no en la URL): por qué se salió y
   * a qué pantalla volver después de entrar. La pantalla de inicio de sesión los lee una vez y los borra.
   */
  private motivoSalida: MotivoSalida | null = null;
  private urlPendiente: string | null = null;

  readonly autenticado = computed(() => this.sesion() !== null);
  readonly usuario = computed(() => this.sesion()?.usuario ?? null);
  /** Empresa con la que se está trabajando; null si el usuario aún no tiene ninguna. */
  readonly empresa = computed(() => this.sesion()?.empresa ?? null);
  /** Permisos del perfil del usuario en la empresa activa (vacío sin empresa). */
  readonly permisos = computed(() => new Set(this.sesion()?.empresa?.permisos ?? []));
  /** Entró con una contraseña temporal: solo puede cambiarla. */
  readonly debeCambiarClave = computed(() => this.sesion()?.usuario.debeCambiarClave ?? false);

  tienePermiso(permiso: string): boolean {
    return this.permisos().has(permiso);
  }

  /** Destino tras iniciar sesión: el cambio de contraseña si es temporal, si no la pantalla pendiente. */
  destinoTrasEntrar(): string {
    return this.debeCambiarClave() ? RUTAS_AUTH.cambiarClave : this.tomarDestino();
  }

  /** Actualiza los datos del usuario en la sesión (tras editar "Mi perfil"). */
  actualizarUsuario(cambios: { nombres: string; apellidos: string }): void {
    this.sesion.update((s) => (s ? { ...s, usuario: { ...s.usuario, ...cambios } } : s));
  }

  /** Token para el interceptor. */
  token(): string | null {
    return this.sesion()?.accessToken ?? null;
  }

  registrar(datos: DatosRegistro): Observable<Sesion> {
    return this.api.registrar(datos).pipe(tap((sesion) => this.sesion.set(sesion)));
  }

  iniciarSesion(credenciales: Credenciales): Observable<Sesion> {
    return this.api.iniciarSesion(credenciales).pipe(tap((sesion) => this.sesion.set(sesion)));
  }

  /** Al arrancar la app: recupera la sesión si la hay. Nunca falla. */
  async restaurar(): Promise<void> {
    try {
      await firstValueFrom(this.renovar());
    } catch {
      this.sesion.set(null);
    }
  }

  /** Pide un access token nuevo con la cookie. Comparte la misma llamada si ya hay una en curso. */
  renovar(): Observable<Sesion> {
    this.renovacion$ ??= this.api.renovar().pipe(
      tap((sesion) => this.sesion.set(sesion)),
      finalize(() => (this.renovacion$ = null)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.renovacion$;
  }

  cambiarEmpresa(idPublico: string): Observable<Sesion> {
    return this.api.cambiarEmpresa(idPublico).pipe(tap((sesion) => this.sesion.set(sesion)));
  }

  /** Cierra la sesión y lleva al inicio de sesión. `vencida`: la sesión ya no se pudo renovar. */
  cerrarSesion(motivo: MotivoSalida = 'salida'): void {
    if (motivo === 'salida') {
      this.api.cerrarSesion().subscribe({ error: () => undefined });
    } else {
      // Al volver a entrar, seguir en la pantalla donde estaba.
      this.recordarDestino(this.router.url);
    }
    this.sesion.set(null);
    this.motivoSalida = motivo;
    void this.router.navigate([RUTAS_AUTH.login]);
  }

  /** Pantalla a la que se quería ir sin sesión; se abre después de iniciar sesión. */
  recordarDestino(url: string): void {
    const propia = url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/auth');
    this.urlPendiente = propia && url !== '/' && url !== '/inicio' ? url : null;
  }

  /** Lee y borra la pantalla pendiente (por defecto, el inicio). */
  tomarDestino(): string {
    const url = this.urlPendiente ?? '/inicio';
    this.urlPendiente = null;
    return url;
  }

  /** Lee y borra el motivo de la última salida, para mostrar el aviso una sola vez. */
  tomarMotivoSalida(): MotivoSalida | null {
    const motivo = this.motivoSalida;
    this.motivoSalida = null;
    return motivo;
  }
}
