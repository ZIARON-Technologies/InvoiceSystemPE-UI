import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { APP_NOMBRE } from '../../../../core/config/app.constants';
import { CanalVerificacion, NOMBRE_CANAL } from '../../../../core/models/seguridad-cuenta.model';
import { AuthService, RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { CODIGOS_ERROR, codigoDeError, mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Código de la aplicación: 6 dígitos (se ignoran espacios). */
const CODIGO_APP = /^\d{6}$/;
/** Código de recuperación: 10 letras y números, con o sin guion. */
const CODIGO_RECUPERACION = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/**
 * Segundo paso del inicio de sesión (/auth/two-factor). La contraseña ya se validó, pero todavía no hay sesión:
 * se pide el código de 6 dígitos de la aplicación autenticadora o, si no se tiene el teléfono, un código de
 * recuperación. El código de 6 dígitos se envía solo al completarse (como en los bancos). Si el paso vence o se
 * agotan los intentos, se vuelve a pedir la contraseña. Con un celular verificado (y proveedor configurado), se
 * puede pedir una vez un código de respaldo por mensaje de texto o llamada.
 */
@Component({
  selector: 'app-two-factor',
  imports: [ReactiveFormsModule, RouterLink, IconComponent, DatePipe],
  template: `
    <div>
      <span class="ui-kpi-icon mb-3"><app-icon name="shield-check" [size]="20" /></span>
      <h1 class="auth-title">Verificación en dos pasos</h1>
      <p class="auth-subtitle">
        @if (conRecuperacion()) {
          Escribe uno de los códigos de recuperación que guardaste al activar la verificación. Cada
          código sirve una sola vez.
        } @else {
          Abre tu aplicación de autenticación (Microsoft Authenticator, Google Authenticator u otra)
          y escribe el código de 6 dígitos de {{ nombreApp }}.
        }
      </p>
    </div>

    @if (vencido(); as mensaje) {
      <div class="ui-alert is-warn" role="alert">
        <app-icon name="clock-3" [size]="17" />
        <span>{{ mensaje }}</span>
      </div>
      <button type="button" class="ui-btn ui-btn-primary ui-btn-lg w-full" (click)="volver()">
        <app-icon name="arrow-left" [size]="18" />Volver a iniciar sesión
      </button>
    } @else {
      <form class="flex flex-col gap-4" novalidate (submit)="verificar($event)">
        <div class="ui-field">
          <label class="ui-label" for="codigo">
            {{ conRecuperacion() ? 'Código de recuperación' : 'Código de 6 dígitos' }}
          </label>
          <div class="ui-input-wrap">
            <app-icon [name]="conRecuperacion() ? 'key-round' : 'lock'" [size]="18" />
            @if (conRecuperacion()) {
              <input
                id="codigo"
                class="ui-input font-mono tracking-wider uppercase"
                placeholder="ABCDE-12345"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                maxlength="11"
                [formControl]="codigo"
                [class.is-invalid]="errorCampo()"
                [attr.aria-invalid]="!!errorCampo()"
                [attr.aria-describedby]="errorCampo() ? 'codigo-error' : 'codigo-ayuda'"
              />
            } @else {
              <input
                id="codigo"
                class="ui-input font-mono text-lg tracking-[0.35em]"
                placeholder="000000"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                [formControl]="codigo"
                [class.is-invalid]="errorCampo()"
                [attr.aria-invalid]="!!errorCampo()"
                [attr.aria-describedby]="errorCampo() ? 'codigo-error' : 'codigo-ayuda'"
                (input)="alEscribir()"
              />
            }
          </div>
          @if (errorCampo(); as e) {
            <p class="ui-field-error" id="codigo-error">{{ e }}</p>
          } @else if (expira(); as hora) {
            <p class="ui-field-help" id="codigo-ayuda">
              Por seguridad, este paso vence a las {{ hora | date: 'HH:mm' }}.
            </p>
          }
        </div>

        @if (error(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" />
            <span>{{ mensaje }}</span>
          </div>
        }

        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="enviando()"
        >
          @if (enviando()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />
            Verificando…
          } @else {
            Verificar e ingresar
            <app-icon name="arrow-right" [size]="18" />
          }
        </button>
      </form>

      <button type="button" class="ui-link self-start text-left" (click)="cambiarModo()">
        {{
          conRecuperacion()
            ? 'Usar el código de mi aplicación'
            : '¿No tienes tu teléfono? Usa un código de recuperación'
        }}
      </button>

      @if (auth.segundoFactorCelular(); as celular) {
        @if (celularEnviado()) {
          <div class="ui-alert is-info" role="status">
            <app-icon name="phone" [size]="17" />
            <span
              >Enviamos un código a tu celular {{ celular.telefono }}. Escríbelo arriba como el de
              la aplicación.</span
            >
          </div>
        } @else {
          <div class="flex flex-col gap-2">
            <span class="text-sm text-muted"
              >¿Sin tu aplicación? Recibe un código en tu celular {{ celular.telefono }}:</span
            >
            <div class="flex flex-wrap gap-2">
              @for (canal of celular.canales; track canal) {
                <button
                  type="button"
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  [disabled]="pidiendoCelular()"
                  (click)="pedirAlCelular(canal)"
                >
                  <app-icon name="phone" [size]="16" />{{ nombreCanal[canal] }}
                </button>
              }
            </div>
          </div>
        }
      }
    }

    @if (!vencido()) {
      <a
        [routerLink]="rutas.login"
        class="ui-link inline-flex items-center gap-1.5 self-start"
        (click)="auth.descartarSegundoFactor()"
      >
        <app-icon name="arrow-left" [size]="16" />
        Volver a iniciar sesión
      </a>
    }
  `,
  host: { class: 'auth-card flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TwoFactorComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly rutas = RUTAS_AUTH;
  protected readonly nombreApp = APP_NOMBRE;
  protected readonly codigo = new FormControl('', { nonNullable: true });
  protected readonly conRecuperacion = signal(false);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Mensaje cuando el paso ya no sirve (venció, intentos agotados o cuenta bloqueada). */
  protected readonly vencido = signal<string | null>(null);
  protected readonly expira = signal(this.auth.segundoFactorExpira());
  protected readonly nombreCanal = NOMBRE_CANAL;
  /** El código de respaldo al celular se pide una sola vez por intento. */
  protected readonly celularEnviado = signal(false);
  protected readonly pidiendoCelular = signal(false);

  /** Respaldo: un código al celular verificado (mensaje de texto o llamada). Se escribe en el mismo campo. */
  protected pedirAlCelular(canal: CanalVerificacion): void {
    if (this.pidiendoCelular()) {
      return;
    }
    this.pidiendoCelular.set(true);
    this.error.set(null);
    this.auth.pedirCodigoAlCelular(canal).subscribe({
      next: () => {
        this.pidiendoCelular.set(false);
        this.celularEnviado.set(true);
        if (this.conRecuperacion()) {
          this.cambiarModo();
        } else {
          queueMicrotask(() => document.getElementById('codigo')?.focus());
        }
      },
      error: (error: unknown) => {
        this.pidiendoCelular.set(false);
        if (codigoDeError(error) === CODIGOS_ERROR.desafioVencido) {
          this.auth.descartarSegundoFactor();
          this.vencido.set(mensajeDeError(error));
          return;
        }
        this.error.set(mensajeDeError(error));
      },
    });
  }

  protected errorCampo(): string | null {
    if (!this.intentado()) {
      return null;
    }
    const valor = this.normalizado();
    if (valor === '') {
      return this.conRecuperacion()
        ? 'Escribe uno de tus códigos de recuperación.'
        : 'Escribe el código de 6 dígitos.';
    }
    if (this.conRecuperacion()) {
      return CODIGO_RECUPERACION.test(valor)
        ? null
        : 'El código de recuperación tiene 10 letras y números. Ejemplo: ABCDE-12345';
    }
    return CODIGO_APP.test(valor) ? null : 'El código tiene 6 dígitos.';
  }

  /** Al completar los 6 dígitos se verifica sin pulsar el botón. */
  protected alEscribir(): void {
    this.error.set(null);
    if (CODIGO_APP.test(this.normalizado()) && !this.enviando()) {
      this.enviar();
    }
  }

  protected cambiarModo(): void {
    this.conRecuperacion.update((valor) => !valor);
    this.codigo.reset();
    this.intentado.set(false);
    this.error.set(null);
    queueMicrotask(() => document.getElementById('codigo')?.focus());
  }

  protected verificar(event: Event): void {
    event.preventDefault();
    this.enviar();
  }

  protected volver(): void {
    this.auth.descartarSegundoFactor();
    void this.router.navigate([RUTAS_AUTH.login]);
  }

  private enviar(): void {
    this.intentado.set(true);
    this.error.set(null);
    if (this.errorCampo() || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.auth.verificarSegundoFactor(this.normalizado()).subscribe({
      next: () => void this.router.navigateByUrl(this.auth.destinoTrasEntrar()),
      error: (error: unknown) => {
        this.enviando.set(false);
        const bloqueada = error instanceof HttpErrorResponse && error.status === 423;
        if (bloqueada || codigoDeError(error) === CODIGOS_ERROR.desafioVencido) {
          this.auth.descartarSegundoFactor();
          this.vencido.set(mensajeDeError(error));
          return;
        }
        this.error.set(mensajeDeError(error));
        this.codigo.reset();
        this.intentado.set(false);
        queueMicrotask(() => document.getElementById('codigo')?.focus());
      },
    });
  }

  private normalizado(): string {
    const valor = this.codigo.value.replace(/\s+/g, '');
    return this.conRecuperacion() ? valor.toUpperCase() : valor;
  }
}
