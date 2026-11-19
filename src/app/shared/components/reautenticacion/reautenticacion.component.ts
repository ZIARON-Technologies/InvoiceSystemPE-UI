import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { SeguridadCuentaApi } from '../../../core/services/api/seguridad-cuenta.api';
import { AuthService } from '../../../core/services/auth/auth.service';
import { ReautenticacionService } from '../../../core/services/auth/reautenticacion.service';
import { erroresPorCampo, mensajeDeError } from '../../../core/utils/errores-api';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';

/** Código de la aplicación (6 dígitos) o de recuperación. */
const CODIGO = /^\s*(\d{3}\s*\d{3}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})\s*$/;

/**
 * Ventana global "Confirma que eres tú": se abre cuando una acción crítica la necesita (ver
 * `ReautenticacionService`). Pide la contraseña y, si la cuenta tiene verificación en dos pasos, el código. Al
 * confirmar, la acción que la pidió se repite sola; al cancelar, la acción no se hace.
 */
@Component({
  selector: 'app-reautenticacion',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [abierto]="!!reauth.pedido()"
      (abiertoChange)="!$event && cancelar()"
      titulo="Confirma que eres tú"
      subtitulo="Por seguridad, esta acción pide tu contraseña otra vez."
      ancho="sm"
    >
      <form
        id="form-reautenticacion"
        class="flex flex-col gap-4"
        novalidate
        (submit)="confirmar($event)"
      >
        <div class="ui-field">
          <label class="ui-label" for="reauth-clave">Tu contraseña</label>
          <div class="ui-input-wrap">
            <app-icon name="lock" [size]="18" />
            <input
              id="reauth-clave"
              class="ui-input pr-11"
              autocomplete="current-password"
              [type]="verClave() ? 'text' : 'password'"
              [formControl]="form.controls.clave"
              [class.is-invalid]="error('clave')"
            />
            <button
              type="button"
              class="ui-input-action"
              [attr.aria-label]="verClave() ? 'Ocultar la contraseña' : 'Ver la contraseña'"
              [attr.aria-pressed]="verClave()"
              (click)="verClave.set(!verClave())"
            >
              <app-icon [name]="verClave() ? 'eye-off' : 'eye'" [size]="18" />
            </button>
          </div>
          @if (error('clave'); as e) {
            <p class="ui-field-error">{{ e }}</p>
          }
        </div>
        @if (reauth.pedido()?.requiereCodigo) {
          <div class="ui-field">
            <label class="ui-label" for="reauth-codigo"
              >Código de tu aplicación o de recuperación</label
            >
            <div class="ui-input-wrap">
              <app-icon name="key-round" [size]="18" />
              <input
                id="reauth-codigo"
                class="ui-input font-mono tracking-[0.2em]"
                autocomplete="one-time-code"
                spellcheck="false"
                maxlength="11"
                placeholder="000000"
                [formControl]="form.controls.codigo"
                [class.is-invalid]="error('codigo')"
              />
            </div>
            @if (error('codigo'); as e) {
              <p class="ui-field-error">{{ e }}</p>
            }
          </div>
        }
        @if (errorGeneral(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
          </div>
        }
      </form>
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn-ghost" (click)="cancelar()">Cancelar</button>
        <button
          type="submit"
          form="form-reautenticacion"
          class="ui-btn ui-btn-primary"
          [disabled]="enviando()"
        >
          @if (enviando()) {
            <app-icon name="loader-circle" [size]="16" class="ui-spin" />
          }
          Confirmar
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReautenticacionComponent {
  protected readonly reauth = inject(ReautenticacionService);
  private readonly api = inject(SeguridadCuentaApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);
  private readonly erroresApi = signal<Record<string, string>>({});

  protected readonly form = this.fb.nonNullable.group({ clave: [''], codigo: [''] });

  constructor() {
    // Cada vez que se abre: formulario limpio y el foco en la contraseña.
    effect(() => {
      if (this.reauth.pedido()) {
        this.form.reset();
        this.intentado.set(false);
        this.errorGeneral.set(null);
        this.erroresApi.set({});
        this.verClave.set(false);
        queueMicrotask(() => document.getElementById('reauth-clave')?.focus());
      }
    });
  }

  protected error(campo: 'clave' | 'codigo'): string | null {
    const api = this.erroresApi()[campo];
    if (api) {
      return api;
    }
    if (!this.intentado()) {
      return null;
    }
    const valor = this.form.controls[campo].value;
    if (campo === 'clave') {
      return valor === '' ? 'Escribe tu contraseña.' : null;
    }
    if (valor.trim() === '') {
      return 'Escribe el código de tu aplicación o un código de recuperación.';
    }
    return CODIGO.test(valor) ? null : 'Revisa el código: el de la aplicación tiene 6 dígitos.';
  }

  protected confirmar(event: Event): void {
    event.preventDefault();
    this.intentado.set(true);
    this.erroresApi.set({});
    this.errorGeneral.set(null);
    const requiereCodigo = !!this.reauth.pedido()?.requiereCodigo;
    if (this.enviando() || this.error('clave') || (requiereCodigo && this.error('codigo'))) {
      return;
    }
    const codigo = requiereCodigo
      ? this.form.controls.codigo.value.replace(/\s+/g, '').toUpperCase()
      : null;
    this.enviando.set(true);
    this.api.reautenticar(this.form.controls.clave.value, codigo).subscribe({
      next: (token) => {
        this.enviando.set(false);
        this.auth.reemplazarToken(token.accessToken, token.accessTokenExpira);
        this.reauth.terminar(true);
      },
      error: (error: unknown) => {
        this.enviando.set(false);
        const errores = erroresPorCampo(error);
        if (errores['clave'] || errores['codigo']) {
          this.erroresApi.set(errores);
          this.form.controls.codigo.reset();
        } else {
          this.errorGeneral.set(mensajeDeError(error));
        }
      },
    });
  }

  protected cancelar(): void {
    if (this.reauth.pedido()) {
      this.reauth.terminar(false);
    }
  }
}
