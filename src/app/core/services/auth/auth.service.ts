import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, map, shareReplay, tap } from 'rxjs';

import {
  Credenciales,
  DatosRegistro,
  DesafioSegundoFactor,
  Sesion,
  Usuario,
  esDesafio,
} from '../../models/sesion.model';
import { CanalVerificacion } from '../../models/seguridad-cuenta.model';
import { CODIGOS_ERROR, codigoDeError } from '../../utils/errores-api';
import { ApiResponse } from '../../interceptors/respuesta-api.interceptor';
import { ToastService } from '../ui/toast.service';
import { AuthApi } from './auth.api';

/**
 * Por qué se llegó al inicio de sesión (se muestra como aviso). `reemplazada`: se inició sesión con la
 * cuenta en otro navegador o dispositivo (la API permite una sola sesión por usuario).
 */
export type MotivoSalida = 'salida' | 'vencida' | 'reemplazada';

/** Pantalla para elegir con qué empresa trabajar (a pantalla completa, fuera del layout). */
export const RUTA_ELEGIR_EMPRESA = '/elegir-empresa';

/** Mensajes entre pestañas del mismo navegador (comparten la cookie de sesión). */
type MensajePestanas =
  { tipo: 'entrada' } | { tipo: 'salida' } | { tipo: 'empresa'; idPublico: string };

/** Rutas de las pantallas sin sesión. */
export const RUTAS_AUTH = {
  login: '/auth/login',
  registro: '/auth/register',
  recuperar: '/auth/recovery',
  confirmarCorreo: '/auth/confirm-email',
  restablecerClave: '/auth/reset-password',
  /** Segundo paso del inicio de sesión (verificación en dos pasos). */
  segundoFactor: '/auth/two-factor',
  /** Cambio obligatorio de la contraseña temporal. */
  cambiarClave: '/auth/change-password',
} as const;

/**
 * Sesión del usuario. El access token queda SOLO en memoria (nunca en localStorage): al recargar la página
 * se pide uno nuevo con `restaurar()`, que la API resuelve con la cookie HttpOnly.
 *
 * Varias pestañas: todas comparten la cookie, así que trabajan con la misma empresa. Cuando una pestaña
 * cambia de empresa, inicia o cierra sesión, avisa a las demás (BroadcastChannel) y estas se ponen al día
 * al instante. Además, cada llamada lleva la empresa de la pantalla (cabecera `X-Empresa`, ver
 * `authInterceptor`) y la API rechaza la que no coincida: una venta nunca se registra en otra empresa.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly canal =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('isp-sesion');

  private readonly sesion = signal<Sesion | null>(null);
  /** Renovación en curso: si varias peticiones reciben 401 a la vez, se renueva una sola vez. */
  private renovacion$: Observable<Sesion> | null = null;

  /**
   * Avisos para la pantalla de inicio de sesión, guardados en memoria (no en la URL): por qué se salió y
   * a qué pantalla volver después de entrar. La pantalla de inicio de sesión los lee una vez y los borra.
   */
  private motivoSalida: MotivoSalida | null = null;
  /**
   * Desafío del segundo paso (solo en memoria): la contraseña fue correcta pero falta el código. No da acceso a
   * nada; la API lo invalida al vencer o tras pocos intentos.
   */
  private readonly desafio = signal<DesafioSegundoFactor | null>(null);
  /** Hay un segundo paso pendiente (la pantalla del código lo exige). */
  readonly segundoFactorPendiente = computed(() => this.desafio() !== null);
  /** Hasta cuándo vale el desafío pendiente (UTC, ISO). */
  readonly segundoFactorExpira = computed(() => this.desafio()?.expiraEl ?? null);
  /** Respaldo del segundo paso: celular verificado (enmascarado) y medios disponibles, si los hay. */
  readonly segundoFactorCelular = computed(() => {
    const desafio = this.desafio();
    return desafio?.telefonoEnmascarado && desafio.canalesTelefono?.length
      ? { telefono: desafio.telefonoEnmascarado, canales: desafio.canalesTelefono }
      : null;
  });
  private urlPendiente: string | null = null;

  /**
   * Quien acaba de crear su cuenta o intentó entrar sin haber confirmado su correo: sus credenciales quedan SOLO en
   * memoria (nunca en storage, URL ni historial) para entrar en cuanto confirme el código, sin volver a escribirlas.
   * Se borran al usarlas, a los 15 minutos o al salir de la pantalla de confirmación.
   */
  private readonly porConfirmar = signal<{
    credenciales: Credenciales;
    desdeRegistro: boolean;
    vence: number;
  } | null>(null);

  /** Se está confirmando el correo de una cuenta recién creada (el panel muestra los pasos para empezar). */
  readonly confirmandoRegistro = computed(() => this.porConfirmar()?.desdeRegistro ?? false);

  readonly autenticado = computed(() => this.sesion() !== null);
  readonly usuario = computed(() => this.sesion()?.usuario ?? null);
  /** Empresa con la que se está trabajando; null si el usuario aún no tiene ninguna. */
  readonly empresa = computed(() => this.sesion()?.empresa ?? null);
  /** Permisos del perfil del usuario en la empresa activa (vacío sin empresa). */
  readonly permisos = computed(() => new Set(this.sesion()?.empresa?.permisos ?? []));
  /** Entró con una contraseña temporal: solo puede cambiarla. */
  readonly debeCambiarClave = computed(() => this.sesion()?.usuario.debeCambiarClave ?? false);
  /** Su contraseña ya cumplió el plazo: se muestra un recordatorio para cambiarla (no obliga). */
  readonly recomendarCambioClave = computed(
    () => this.sesion()?.usuario.recomendarCambioClave ?? false,
  );
  /** Empresas a las que tiene acceso el usuario. */
  readonly totalEmpresas = computed(() => this.sesion()?.totalEmpresas ?? 0);
  /** Tiene empresas pero aún no eligió con cuál trabajar: se le muestra "Elige tu empresa". */
  readonly debeElegirEmpresa = computed(
    () =>
      this.sesion() !== null &&
      !this.debeCambiarClave() &&
      this.empresa() === null &&
      this.totalEmpresas() > 0,
  );

  constructor() {
    if (this.canal) {
      const canal = this.canal;
      canal.onmessage = (evento: MessageEvent<MensajePestanas>) =>
        this.alRecibirDeOtraPestana(evento.data);
      inject(DestroyRef).onDestroy(() => canal.close());
    }
  }

  tienePermiso(permiso: string): boolean {
    return this.permisos().has(permiso);
  }

  /**
   * Destino tras iniciar sesión: el cambio de contraseña si es temporal; "Elige tu empresa" si tiene
   * varias (la pantalla pendiente se abre después de elegir); si no, la pantalla pendiente.
   */
  destinoTrasEntrar(): string {
    if (this.debeCambiarClave()) {
      return RUTAS_AUTH.cambiarClave;
    }
    return this.debeElegirEmpresa() ? RUTA_ELEGIR_EMPRESA : this.tomarDestino();
  }

  /** Oculta el recordatorio de cambiar la contraseña ("Recordar luego" o tras cambiarla); vuelve al iniciar sesión. */
  ocultarRecordatorioClave(): void {
    this.sesion.update((s) =>
      s ? { ...s, usuario: { ...s.usuario, recomendarCambioClave: false } } : s,
    );
  }

  /** Actualiza los datos del usuario en la sesión (tras editar "Mi perfil"). */
  actualizarUsuario(
    cambios: Pick<Usuario, 'nombres' | 'apellidoPaterno' | 'apellidoMaterno'>,
  ): void {
    this.sesion.update((s) => (s ? { ...s, usuario: { ...s.usuario, ...cambios } } : s));
  }

  /** Token para el interceptor. */
  token(): string | null {
    return this.sesion()?.accessToken ?? null;
  }

  registrar(datos: DatosRegistro): Observable<ApiResponse<null>> {
    // Crear una cuenta no equivale a iniciar sesión: la persona decide cuándo entrar con sus credenciales.
    return this.api.registrar(datos);
  }

  /**
   * Inicia sesión. La API cierra la sesión que el usuario tuviera abierta en otro navegador. Si la cuenta tiene
   * verificación en dos pasos, aún no hay sesión: devuelve `'segundoFactor'` y la pantalla pide el código.
   */
  iniciarSesion(credenciales: Credenciales): Observable<'sesion' | 'segundoFactor'> {
    return this.api.iniciarSesion(credenciales).pipe(
      map((respuesta) => {
        if (esDesafio(respuesta)) {
          this.desafio.set(respuesta);
          return 'segundoFactor' as const;
        }
        this.desafio.set(null);
        this.abrir(respuesta);
        return 'sesion' as const;
      }),
    );
  }

  /** Segundo paso: abre la sesión si el código (de la aplicación o de recuperación) es correcto. */
  verificarSegundoFactor(codigo: string): Observable<Sesion> {
    const desafio = this.desafio();
    if (!desafio) {
      throw new Error('No hay un inicio de sesión pendiente de verificación.');
    }
    return this.api.verificarSegundoFactor(desafio.desafio, codigo).pipe(
      tap((sesion) => {
        this.desafio.set(null);
        this.abrir(sesion);
      }),
    );
  }

  /** Pide un código de respaldo al celular verificado (una sola vez por intento de inicio de sesión). */
  pedirCodigoAlCelular(canal: CanalVerificacion): Observable<void> {
    const desafio = this.desafio();
    if (!desafio) {
      throw new Error('No hay un inicio de sesión pendiente de verificación.');
    }
    return this.api.codigoAlCelular(desafio.desafio, canal);
  }

  /**
   * Reemplaza el token de acceso por el que devuelve la API al confirmar la identidad para una acción crítica
   * (lleva la marca de reautenticación por unos minutos). La sesión y la empresa no cambian.
   */
  reemplazarToken(accessToken: string, expiraEl: string): void {
    this.sesion.update((sesion) => (sesion ? { ...sesion, accessToken, expiraEl } : sesion));
  }

  /** Olvida el segundo paso pendiente (venció, se agotaron los intentos o se volvió al inicio de sesión). */
  descartarSegundoFactor(): void {
    this.desafio.set(null);
  }

  /** Al arrancar la app: recupera la sesión si la hay. Nunca falla. */
  async restaurar(): Promise<void> {
    try {
      await firstValueFrom(this.renovar());
    } catch (error) {
      this.sesion.set(null);
      if (codigoDeError(error) === CODIGOS_ERROR.sesionReemplazada) {
        this.motivoSalida = 'reemplazada';
      }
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

  /** Pasa la sesión a otra empresa. Las otras pestañas también cambian (comparten la sesión). */
  cambiarEmpresa(idPublico: string): Observable<Sesion> {
    return this.api.cambiarEmpresa(idPublico).pipe(
      tap((sesion) => {
        this.sesion.set(sesion);
        this.avisarAOtrasPestanas({ tipo: 'empresa', idPublico });
      }),
    );
  }

  /**
   * Pone esta pestaña al día con la sesión de la cookie (por ejemplo, si la API avisó que la empresa cambió
   * en otra pestaña) y avisa con qué empresa se trabaja ahora.
   */
  sincronizar(): void {
    const antes = this.empresa()?.idPublico ?? null;
    this.renovar().subscribe({
      next: (sesion) => this.avisarSiCambioLaEmpresa(antes, sesion),
      error: (error: unknown) =>
        this.cerrarSesion(
          codigoDeError(error) === CODIGOS_ERROR.sesionReemplazada ? 'reemplazada' : 'vencida',
        ),
    });
  }

  /** Avisa si la sesión renovada es de otra empresa que la de la pantalla (se cambió en otra pestaña). */
  avisarSiCambioLaEmpresa(empresaAntes: string | null, sesion: Sesion): void {
    if (sesion.empresa && sesion.empresa.idPublico !== empresaAntes) {
      this.toast.mostrar(
        `Cambiaste de empresa en otra pestaña. Esta también trabaja ahora con ${sesion.empresa.razonSocial}`,
        'info',
        7000,
      );
    }
  }

  /**
   * Cierra la sesión y lleva al inicio de sesión. `vencida`: la sesión ya no se pudo renovar;
   * `reemplazada`: se inició sesión con la cuenta en otro navegador.
   */
  cerrarSesion(motivo: MotivoSalida = 'salida'): void {
    if (motivo === 'salida') {
      this.api.cerrarSesion().subscribe({ error: () => undefined });
      this.avisarAOtrasPestanas({ tipo: 'salida' });
    } else {
      // Al volver a entrar, seguir en la pantalla donde estaba.
      this.recordarDestino(this.router.url);
    }
    this.sesion.set(null);
    this.motivoSalida = motivo;
    void this.router.navigate([RUTAS_AUTH.login]);
  }

  /** Guarda en memoria las credenciales de una cuenta que debe confirmar su correo antes de entrar. */
  recordarParaConfirmar(credenciales: Credenciales, desdeRegistro: boolean): void {
    this.porConfirmar.set({ credenciales, desdeRegistro, vence: Date.now() + 15 * 60_000 });
  }

  /** Borra las credenciales que esperaban la confirmación del correo. */
  olvidarParaConfirmar(): void {
    this.porConfirmar.set(null);
  }

  /**
   * Tras confirmar el correo, entra con las credenciales guardadas (si son de ese correo y siguen vigentes) y las
   * borra. Sin credenciales devuelve null: la persona inicia sesión por su cuenta.
   */
  entrarTrasConfirmar(correo: string): Observable<'sesion' | 'segundoFactor'> | null {
    const pendiente = this.porConfirmar();
    this.porConfirmar.set(null);
    const mismoCorreo =
      pendiente?.credenciales.correo.trim().toLowerCase() === correo.trim().toLowerCase();
    if (!pendiente || !mismoCorreo || pendiente.vence < Date.now()) {
      return null;
    }
    return this.iniciarSesion(pendiente.credenciales);
  }

  /** Pantalla a la que se quería ir sin sesión; se abre después de iniciar sesión. */
  recordarDestino(url: string): void {
    const propia = url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/auth');
    const sinDestino = url === '/' || url === '/inicio' || url.startsWith(RUTA_ELEGIR_EMPRESA);
    this.urlPendiente = propia && !sinDestino ? url : null;
  }

  /** Lee y borra la pantalla pendiente (por defecto, el inicio). */
  tomarDestino(): string {
    const url = this.urlPendiente ?? '/inicio';
    this.urlPendiente = null;
    return url;
  }

  private abrir(sesion: Sesion): void {
    this.sesion.set(sesion);
    this.avisarAOtrasPestanas({ tipo: 'entrada' });
  }

  private avisarAOtrasPestanas(mensaje: MensajePestanas): void {
    this.canal?.postMessage(mensaje);
  }

  /** Otra pestaña del mismo navegador inició o cerró sesión, o cambió de empresa. */
  private alRecibirDeOtraPestana(mensaje: MensajePestanas): void {
    switch (mensaje.tipo) {
      case 'salida':
        if (this.autenticado()) {
          this.sesion.set(null);
          this.motivoSalida = 'salida';
          void this.router.navigate([RUTAS_AUTH.login]);
        }
        break;
      case 'entrada':
        // Entró en otra pestaña: esta (que estaba en el inicio de sesión) entra también.
        if (!this.autenticado()) {
          void this.restaurar().then(() => {
            if (this.autenticado()) {
              void this.router.navigateByUrl(this.destinoTrasEntrar());
            }
          });
        }
        break;
      case 'empresa':
        if (this.autenticado() && this.empresa()?.idPublico !== mensaje.idPublico) {
          this.sincronizar();
        }
        break;
    }
  }

  /** Lee y borra el motivo de la última salida, para mostrar el aviso una sola vez. */
  tomarMotivoSalida(): MotivoSalida | null {
    const motivo = this.motivoSalida;
    this.motivoSalida = null;
    return motivo;
  }
}
