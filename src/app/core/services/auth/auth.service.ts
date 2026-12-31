import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, map, shareReplay, tap } from 'rxjs';

import {
  Credentials,
  RecordData,
  SecondFactorChallenge,
  Session,
  User,
  isChallenge,
} from '../../models/session.model';
import { VerificationChannel } from '../../models/account-security.model';
import { ERROR_CODES, errorCode } from '../../utils/api-errors';
import { ApiResponse } from '../../interceptors/api-response.interceptor';
import { ToastService } from '../ui/toast.service';
import { AuthApi } from './auth.api';

import { tx } from '../../i18n/tx';
import { syncLanguage } from '../../i18n/language';
/**
 * Por qué se llegó al inicio de sesión (se muestra como aviso). `reemplazada`: se inició sesión con la
 * cuenta en otro navegador o dispositivo (la API permite una sola sesión por usuario).
 */
export type OutputReason = 'signed-out' | 'expired' | 'replaced';

/** Pantalla para elegir con qué empresa trabajar (a pantalla completa, fuera del layout). */
export const PATH_CHOOSE_COMPANY = '/choose-company';

/** Mensajes entre pestañas del mismo navegador (comparten la cookie de sesión). */
type TabMessage =
  { type: 'input' } | { type: 'signed-out' } | { type: 'company'; publicId: string };

/** Rutas de las pantallas sin sesión. */
export const AUTH_PATHS = {
  login: '/auth/login',
  record: '/auth/register',
  recover: '/auth/recovery',
  confirmEmail: '/auth/confirm-email',
  resetPassword: '/auth/reset-password',
  /** Segundo paso del inicio de sesión (verificación en dos pasos). */
  secondFactor: '/auth/two-factor',
  /** Cambio obligatorio de la contraseña temporal. */
  changePassword: '/auth/change-password',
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
  private readonly channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('isp-session');

  private readonly session = signal<Session | null>(null);
  /** Renovación en curso: si varias peticiones reciben 401 a la vez, se renueva una sola vez. */
  private renewal$: Observable<Session> | null = null;

  /**
   * Avisos para la pantalla de inicio de sesión, guardados en memoria (no en la URL): por qué se salió y
   * a qué pantalla volver después de entrar. La pantalla de inicio de sesión los lee una vez y los borra.
   */
  private outputReason: OutputReason | null = null;
  /**
   * Desafío del segundo paso (solo en memoria): la contraseña fue correcta pero falta el código. No da acceso a
   * nada; la API lo invalida al vencer o tras pocos intentos.
   */
  private readonly challenge = signal<SecondFactorChallenge | null>(null);
  /** Hay un segundo paso pendiente (la pantalla del código lo exige). */
  readonly pendingSecondFactor = computed(() => this.challenge() !== null);
  /** Hasta cuándo vale el desafío pendiente (UTC, ISO). */
  readonly secondFactorExpires = computed(() => this.challenge()?.expiresAt ?? null);
  /** Respaldo del segundo paso: celular verificado (enmascarado) y medios disponibles, si los hay. */
  readonly mobileSecondFactor = computed(() => {
    const challenge = this.challenge();
    return challenge?.maskedPhone && challenge.phoneChannels?.length
      ? { phone: challenge.maskedPhone, channels: challenge.phoneChannels }
      : null;
  });
  private pendingUrl: string | null = null;

  /**
   * Quien acaba de crear su cuenta o intentó entrar sin haber confirmado su correo: sus credenciales quedan SOLO en
   * memoria (nunca en storage, URL ni historial) para entrar en cuanto confirme el código, sin volver a escribirlas.
   * Se borran al usarlas, a los 15 minutos o al salir de la pantalla de confirmación.
   */
  private readonly byConfirm = signal<{
    credentials: Credentials;
    fromRecord: boolean;
    expires: number;
  } | null>(null);

  /** Se está confirmando el correo de una cuenta recién creada (el panel muestra los pasos para empezar). */
  readonly recordConfirming = computed(() => this.byConfirm()?.fromRecord ?? false);

  readonly authenticated = computed(() => this.session() !== null);
  readonly user = computed(() => this.session()?.user ?? null);
  /** Empresa con la que se está trabajando; null si el usuario aún no tiene ninguna. */
  readonly company = computed(() => this.session()?.company ?? null);
  /** Permisos del perfil del usuario en la empresa activa (vacío sin empresa). */
  readonly permissions = computed(() => new Set(this.session()?.company?.permissions ?? []));
  /** Entró con una contraseña temporal: solo puede cambiarla. */
  readonly mustChangePassword = computed(() => this.session()?.user.mustChangePassword ?? false);
  /** Su contraseña ya cumplió el plazo: se muestra un recordatorio para cambiarla (no obliga). */
  readonly recommendPasswordChange = computed(
    () => this.session()?.user.recommendPasswordChange ?? false,
  );
  /** Empresas a las que tiene acceso el usuario. */
  readonly companiesTotal = computed(() => this.session()?.companiesTotal ?? 0);
  /** Tiene empresas pero aún no eligió con cuál trabajar: se le muestra "Elige tu empresa". */
  readonly mustChooseCompany = computed(
    () =>
      this.session() !== null &&
      !this.mustChangePassword() &&
      this.company() === null &&
      this.companiesTotal() > 0,
  );

  constructor() {
    if (this.channel) {
      const channel = this.channel;
      channel.onmessage = (event: MessageEvent<TabMessage>) =>
        this.onReceiveOtherTab(event.data);
      inject(DestroyRef).onDestroy(() => channel.close());
    }
  }

  hasPermission(permission: string): boolean {
    return this.permissions().has(permission);
  }

  /**
   * Destino tras iniciar sesión: el cambio de contraseña si es temporal; "Elige tu empresa" si tiene
   * varias (la pantalla pendiente se abre después de elegir); si no, la pantalla pendiente.
   */
  destinationAfterEnter(): string {
    if (this.mustChangePassword()) {
      return AUTH_PATHS.changePassword;
    }
    return this.mustChooseCompany() ? PATH_CHOOSE_COMPANY : this.takeDestination();
  }

  /** Oculta el recordatorio de cambiar la contraseña ("Recordar luego" o tras cambiarla); vuelve al iniciar sesión. */
  hidePasswordReminder(): void {
    this.session.update((s) =>
      s ? { ...s, user: { ...s.user, recommendPasswordChange: false } } : s,
    );
  }

  /** Actualiza los datos del usuario en la sesión (tras editar "Mi perfil"). */
  updateUser(
    changes: Pick<User, 'names' | 'paternalSurname' | 'maternalSurname'>,
  ): void {
    this.session.update((s) => (s ? { ...s, user: { ...s.user, ...changes } } : s));
  }

  /** Token para el interceptor. */
  token(): string | null {
    return this.session()?.accessToken ?? null;
  }

  register(data: RecordData): Observable<ApiResponse<null>> {
    // Crear una cuenta no equivale a iniciar sesión: la persona decide cuándo entrar con sus credenciales.
    return this.api.register(data);
  }

  /**
   * Inicia sesión. La API cierra la sesión que el usuario tuviera abierta en otro navegador. Si la cuenta tiene
   * verificación en dos pasos, aún no hay sesión: devuelve `'segundoFactor'` y la pantalla pide el código.
   */
  signIn(credentials: Credentials): Observable<'session' | 'secondFactor'> {
    return this.api.signIn(credentials).pipe(
      map((response) => {
        if (isChallenge(response)) {
          this.challenge.set(response);
          return 'secondFactor' as const;
        }
        this.challenge.set(null);
        this.open(response);
        return 'session' as const;
      }),
    );
  }

  /** Segundo paso: abre la sesión si el código (de la aplicación o de recuperación) es correcto. */
  verifySecondFactor(code: string): Observable<Session> {
    const challenge = this.challenge();
    if (!challenge) {
      throw new Error(tx('core.thereNoSignPendingVerification'));
    }
    return this.api.verifySecondFactor(challenge.challenge, code).pipe(
      tap((session) => {
        this.challenge.set(null);
        this.open(session);
      }),
    );
  }

  /** Pide un código de respaldo al celular verificado (una sola vez por intento de inicio de sesión). */
  requestCodeOnMobile(channel: VerificationChannel): Observable<void> {
    const challenge = this.challenge();
    if (!challenge) {
      throw new Error(tx('core.thereNoSignPendingVerification'));
    }
    return this.api.codeOnMobile(challenge.challenge, channel);
  }

  /**
   * Reemplaza el token de acceso por el que devuelve la API al confirmar la identidad para una acción crítica
   * (lleva la marca de reautenticación por unos minutos). La sesión y la empresa no cambian.
   */
  replaceToken(accessToken: string, expiresAt: string): void {
    this.session.update((session) => (session ? { ...session, accessToken, expiresAt } : session));
  }

  /** Olvida el segundo paso pendiente (venció, se agotaron los intentos o se volvió al inicio de sesión). */
  discardSecondFactor(): void {
    this.challenge.set(null);
  }

  /** Al arrancar la app: recupera la sesión si la hay. Nunca falla. */
  async restore(): Promise<void> {
    try {
      await firstValueFrom(this.renew());
    } catch (error) {
      this.session.set(null);
      if (errorCode(error) === ERROR_CODES.replacedSession) {
        this.outputReason = 'replaced';
      }
    }
  }

  /** Pide un access token nuevo con la cookie. Comparte la misma llamada si ya hay una en curso. */
  renew(): Observable<Session> {
    this.renewal$ ??= this.api.renew().pipe(
      tap((session) => this.session.set(session)),
      finalize(() => (this.renewal$ = null)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.renewal$;
  }

  /** Pasa la sesión a otra empresa. Las otras pestañas también cambian (comparten la sesión). */
  changeCompany(publicId: string): Observable<Session> {
    return this.api.changeCompany(publicId).pipe(
      tap((session) => {
        this.session.set(session);
        this.notifyOtherTabs({ type: 'company', publicId });
      }),
    );
  }

  /**
   * Pone esta pestaña al día con la sesión de la cookie (por ejemplo, si la API avisó que la empresa cambió
   * en otra pestaña) y avisa con qué empresa se trabaja ahora.
   */
  sync(): void {
    const before = this.company()?.publicId ?? null;
    this.renew().subscribe({
      next: (session) => this.notifyCompanyChangeIf(before, session),
      error: (error: unknown) =>
        this.signOut(
          errorCode(error) === ERROR_CODES.replacedSession ? 'replaced' : 'expired',
        ),
    });
  }

  /** Avisa si la sesión renovada es de otra empresa que la de la pantalla (se cambió en otra pestaña). */
  notifyCompanyChangeIf(companyBefore: string | null, session: Session): void {
    if (session.company && session.company.publicId !== companyBefore) {
      this.toast.show(
        tx('core.switchedCompaniesAnotherTabOne', { legalName: session.company.legalName }),
        'info',
        7000,
      );
    }
  }

  /**
   * Cierra la sesión y lleva al inicio de sesión. `vencida`: la sesión ya no se pudo renovar;
   * `reemplazada`: se inició sesión con la cuenta en otro navegador.
   */
  signOut(reason: OutputReason = 'signed-out'): void {
    if (reason === 'signed-out') {
      this.api.signOut().subscribe({ error: () => undefined });
      this.notifyOtherTabs({ type: 'signed-out' });
    } else {
      // Al volver a entrar, seguir en la pantalla donde estaba.
      this.rememberDestination(this.router.url);
    }
    this.session.set(null);
    this.outputReason = reason;
    void this.router.navigate([AUTH_PATHS.login]);
  }

  /** Guarda en memoria las credenciales de una cuenta que debe confirmar su correo antes de entrar. */
  rememberForConfirm(credentials: Credentials, fromRecord: boolean): void {
    this.byConfirm.set({ credentials, fromRecord, expires: Date.now() + 15 * 60_000 });
  }

  /** Borra las credenciales que esperaban la confirmación del correo. */
  forgetForConfirm(): void {
    this.byConfirm.set(null);
  }

  /**
   * Tras confirmar el correo, entra con las credenciales guardadas (si son de ese correo y siguen vigentes) y las
   * borra. Sin credenciales devuelve null: la persona inicia sesión por su cuenta.
   */
  enterAfterConfirm(email: string): Observable<'session' | 'secondFactor'> | null {
    const pending = this.byConfirm();
    this.byConfirm.set(null);
    const sameEmail =
      pending?.credentials.email.trim().toLowerCase() === email.trim().toLowerCase();
    if (!pending || !sameEmail || pending.expires < Date.now()) {
      return null;
    }
    return this.signIn(pending.credentials);
  }

  /** Pantalla a la que se quería ir sin sesión; se abre después de iniciar sesión. */
  rememberDestination(url: string): void {
    const own = url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/auth');
    const withoutDestination = url === '/' || url === '/start' || url.startsWith(PATH_CHOOSE_COMPANY);
    this.pendingUrl = own && !withoutDestination ? url : null;
  }

  /** Lee y borra la pantalla pendiente (por defecto, el inicio). */
  takeDestination(): string {
    const url = this.pendingUrl ?? '/start';
    this.pendingUrl = null;
    return url;
  }

  private open(session: Session): void {
    syncLanguage(session.user?.language);
    this.session.set(session);
    this.notifyOtherTabs({ type: 'input' });
  }

  private notifyOtherTabs(message: TabMessage): void {
    this.channel?.postMessage(message);
  }

  /** Otra pestaña del mismo navegador inició o cerró sesión, o cambió de empresa. */
  private onReceiveOtherTab(message: TabMessage): void {
    switch (message.type) {
      case 'signed-out':
        if (this.authenticated()) {
          this.session.set(null);
          this.outputReason = 'signed-out';
          void this.router.navigate([AUTH_PATHS.login]);
        }
        break;
      case 'input':
        // Entró en otra pestaña: esta (que estaba en el inicio de sesión) entra también.
        if (!this.authenticated()) {
          void this.restore().then(() => {
            if (this.authenticated()) {
              void this.router.navigateByUrl(this.destinationAfterEnter());
            }
          });
        }
        break;
      case 'company':
        if (this.authenticated() && this.company()?.publicId !== message.publicId) {
          this.sync();
        }
        break;
    }
  }

  /** Lee y borra el motivo de la última salida, para mostrar el aviso una sola vez. */
  takeOutputReason(): OutputReason | null {
    const reason = this.outputReason;
    this.outputReason = null;
    return reason;
  }
}
