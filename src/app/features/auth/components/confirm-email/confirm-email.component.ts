import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService, RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { tokenDelFragmento } from '../../../../core/utils/enlaces';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Código de 6 dígitos (se aceptan espacios). */
const CODIGO = /^\s*\d{3}\s*\d{3}\s*$/;

/**
 * Estado que llega al crear la cuenta (`codigoEnviado`: la API ya envió el código) o al intentar entrar sin haber
 * confirmado el correo (`pedirCodigo`: se pide uno nuevo al abrir).
 */
interface EstadoNavegacion {
  correo?: string;
  codigoEnviado?: boolean;
  pedirCodigo?: boolean;
}

/**
 * Confirmar el correo de dos formas:
 * - Con el enlace del correo: el token viene en el fragmento (`#token=…`), que no viaja al servidor ni queda en
 *   los registros del proxy, y se envía una sola vez a la API.
 * - Con un código de 6 dígitos: se llega al crear la cuenta o desde el inicio de sesión (la cuenta debe confirmar su
 *   correo) con el correo en el estado de la navegación; el código se copia del correo y se pega aquí (al completar
 *   los 6 dígitos se envía solo). Si `AuthService` guardó las credenciales, al confirmar se entra de una vez.
 */
@Component({
  selector: 'app-confirm-email',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">Confirma tu correo</h1>
      <p class="auth-subtitle">
        @if (modo() === 'codigo' && enviadoA(); as destino) {
          Te enviamos un código de 6 dígitos a <strong class="text-text">{{ destino }}</strong>.
          Cópialo del correo y pégalo aquí.
        } @else if (modo() === 'codigo') {
          Te enviaremos un código de 6 dígitos para comprobar que el correo es tuyo.
        } @else {
          Estamos validando que esta dirección te pertenece.
        }
      </p>
    </div>

    @if (confirmado()) {
      <div class="ui-alert is-ok" role="status">
        <app-icon name="circle-check" [size]="18" />
        <span><strong>Correo confirmado.</strong> Ya puedes ingresar al sistema.</span>
      </div>
      <a [routerLink]="rutas.login" class="ui-btn ui-btn-primary w-full">
        Iniciar sesión <app-icon name="arrow-right" [size]="18" />
      </a>
    } @else if (modo() === 'enlace') {
      @if (cargando()) {
        <div class="ui-alert is-info" role="status">
          <app-icon name="loader-circle" [size]="18" class="ui-spin" />
          <span>Confirmando tu correo…</span>
        </div>
      } @else if (error(); as mensaje) {
        <div class="ui-alert is-err" role="alert">
          <app-icon name="circle-alert" [size]="18" />
          <span>{{ mensaje }}</span>
        </div>
        <button type="button" class="ui-btn ui-btn-primary w-full" (click)="usarCodigo()">
          Confirmar con un código <app-icon name="key-round" [size]="18" />
        </button>
        <a [routerLink]="rutas.login" class="ui-btn ui-btn-ghost w-full">Volver a iniciar sesión</a>
      }
    } @else {
      <form class="flex flex-col gap-4" novalidate [formGroup]="form" (submit)="enviar($event)">
        <div class="ui-field" [hidden]="enviadoA()">
          <label class="ui-label" for="correo">Correo electrónico</label>
          <div class="ui-input-wrap">
            <app-icon name="mail" [size]="18" />
            <input
              id="correo"
              type="email"
              class="ui-input"
              formControlName="correo"
              autocomplete="username"
              autocapitalize="off"
              spellcheck="false"
              placeholder="nombre@empresa.pe"
              [class.is-invalid]="errorCampo('correo')"
            />
          </div>
          @if (errorCampo('correo'); as e) {
            <p class="ui-field-error">{{ e }}</p>
          }
        </div>

        @if (enviadoA(); as destino) {
          <div class="ui-alert is-info" role="status">
            <app-icon name="mail" [size]="17" />
            <span
              >¿No te llegó? Revisa la carpeta de correo no deseado o pide otro código.
              <button type="button" class="ui-link" (click)="cambiarCorreo()">
                Usar otro correo
              </button></span
            >
          </div>
          <div class="ui-field">
            <label class="ui-label" for="codigo">Código del correo</label>
            <div class="ui-input-wrap">
              <app-icon name="key-round" [size]="18" />
              <input
                id="codigo"
                class="ui-input font-mono tracking-[0.3em]"
                formControlName="codigo"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="000000"
                maxlength="7"
                [class.is-invalid]="errorCampo('codigo')"
                (input)="alEscribirCodigo()"
              />
            </div>
            @if (errorCampo('codigo'); as e) {
              <p class="ui-field-error">{{ e }}</p>
            } @else {
              <p class="ui-field-help">
                Al completar los 6 dígitos se confirma solo. Vence en unos minutos.
              </p>
            }
          </div>
        }

        @if (error(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
          </div>
        }

        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="cargando()"
        >
          @if (cargando()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />
          } @else {
            <app-icon [name]="enviadoA() ? 'circle-check' : 'send'" [size]="18" />
          }
          {{ enviadoA() ? 'Confirmar correo' : 'Enviarme un código' }}
        </button>
        @if (enviadoA()) {
          <button
            type="button"
            class="ui-btn ui-btn-ghost w-full"
            [disabled]="cargando()"
            (click)="pedirCodigo()"
          >
            <app-icon name="rotate-ccw" [size]="17" />Enviar otro código
          </button>
        }
      </form>
      <p class="m-0 text-center text-muted">
        <a [routerLink]="rutas.login" class="ui-link">Volver a iniciar sesión</a>
      </p>
    }
  `,
  host: { class: 'auth-card flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmEmailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AuthApi);
  private readonly fb = inject(FormBuilder);

  protected readonly rutas = RUTAS_AUTH;
  protected readonly modo = signal<'enlace' | 'codigo'>('enlace');
  protected readonly cargando = signal(false);
  protected readonly confirmado = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly enviadoA = signal<string | null>(null);
  protected readonly intentado = signal(false);
  private readonly erroresApi = signal<Record<string, string>>({});

  private readonly estado = (history.state as EstadoNavegacion | null) ?? {};

  protected readonly form = this.fb.nonNullable.group({
    correo: [this.estado.correo ?? '', [Validators.required, Validators.email]],
    codigo: [''],
  });

  constructor() {
    // Las credenciales en memoria solo sirven mientras se confirma en esta pantalla.
    inject(DestroyRef).onDestroy(() => this.auth.olvidarParaConfirmar());
    this.route.fragment.pipe(take(1)).subscribe((fragmento) => {
      const token = tokenDelFragmento(fragmento);
      if (token) {
        this.confirmarEnlace(token);
        return;
      }
      this.usarCodigo();
      const correo = this.form.controls.correo.value.trim();
      if (correo && this.estado.codigoEnviado) {
        this.enviadoA.set(correo);
        queueMicrotask(() => document.getElementById('codigo')?.focus());
      } else if (correo && this.estado.pedirCodigo) {
        this.pedirCodigo();
      }
    });
  }

  /** Al pegar o completar los 6 dígitos, confirma sin pulsar el botón. */
  protected alEscribirCodigo(): void {
    if (this.erroresApi()['codigo']) {
      this.erroresApi.set({});
    }
    if (this.form.controls.codigo.value.replace(/\D/g, '').length === 6 && !this.cargando()) {
      this.confirmarCodigo();
    }
  }

  /** Vuelve a pedir el correo (por ejemplo, si se escribió mal). */
  protected cambiarCorreo(): void {
    this.enviadoA.set(null);
    this.error.set(null);
    this.erroresApi.set({});
    this.form.controls.codigo.reset();
    queueMicrotask(() => document.getElementById('correo')?.focus());
  }

  protected usarCodigo(): void {
    this.modo.set('codigo');
    this.error.set(null);
    queueMicrotask(() => document.getElementById('correo')?.focus());
  }

  protected errorCampo(campo: 'correo' | 'codigo'): string | null {
    const api = this.erroresApi()[campo];
    if (api) {
      return api;
    }
    if (!this.intentado()) {
      return null;
    }
    const control = this.form.controls[campo];
    if (campo === 'correo') {
      return control.hasError('required')
        ? 'Escribe tu correo.'
        : control.hasError('email')
          ? 'Ese correo no parece válido. Ejemplo: nombre@empresa.pe'
          : null;
    }
    if (control.value.trim() === '') {
      return 'Escribe el código de 6 dígitos que te llegó.';
    }
    return CODIGO.test(control.value) ? null : 'El código tiene 6 dígitos.';
  }

  /** Primero pide el código; con el código ya pedido, confirma. */
  protected enviar(event: Event): void {
    event.preventDefault();
    if (this.enviadoA()) {
      this.confirmarCodigo();
    } else {
      this.pedirCodigo();
    }
  }

  protected pedirCodigo(): void {
    this.intentado.set(true);
    this.erroresApi.set({});
    this.error.set(null);
    if (this.cargando() || this.errorCampo('correo')) {
      return;
    }
    const correo = this.form.controls.correo.value.trim();
    this.cargando.set(true);
    this.api.pedirCodigoConfirmacion(correo).subscribe({
      next: () => {
        this.cargando.set(false);
        this.enviadoA.set(correo);
        this.intentado.set(false);
        this.form.controls.codigo.reset();
        queueMicrotask(() => document.getElementById('codigo')?.focus());
      },
      error: (error: unknown) => {
        this.cargando.set(false);
        this.error.set(mensajeDeError(error));
      },
    });
  }

  private confirmarCodigo(): void {
    this.intentado.set(true);
    this.erroresApi.set({});
    this.error.set(null);
    if (this.cargando() || this.errorCampo('correo') || this.errorCampo('codigo')) {
      return;
    }
    this.cargando.set(true);
    const correo = this.form.controls.correo.value.trim();
    const codigo = this.form.controls.codigo.value.replace(/\s+/g, '');
    this.api.confirmarCorreoConCodigo(correo, codigo).subscribe({
      next: () => this.entrarOMostrarConfirmado(correo),
      error: (error: unknown) => {
        this.cargando.set(false);
        const errores = erroresPorCampo(error);
        if (errores['codigo']) {
          this.erroresApi.set(errores);
          this.form.controls.codigo.reset();
        } else {
          this.error.set(mensajeDeError(error));
        }
      },
    });
  }

  /** Con las credenciales en memoria entra de una vez; si no, muestra que ya puede iniciar sesión. */
  private entrarOMostrarConfirmado(correo: string): void {
    const entrar = this.auth.entrarTrasConfirmar(correo);
    if (!entrar) {
      this.cargando.set(false);
      this.confirmado.set(true);
      return;
    }
    entrar.subscribe({
      next: (resultado) =>
        void this.router.navigateByUrl(
          resultado === 'segundoFactor' ? RUTAS_AUTH.segundoFactor : this.auth.destinoTrasEntrar(),
        ),
      error: () => {
        this.cargando.set(false);
        this.confirmado.set(true);
      },
    });
  }

  private confirmarEnlace(token: string): void {
    this.cargando.set(true);
    this.api.confirmarCorreo(token).subscribe({
      next: () => {
        this.cargando.set(false);
        this.confirmado.set(true);
      },
      error: (error: unknown) => {
        this.cargando.set(false);
        this.error.set(`${mensajeDeError(error)} Puedes confirmarlo con un código de 6 dígitos.`);
      },
    });
  }
}
