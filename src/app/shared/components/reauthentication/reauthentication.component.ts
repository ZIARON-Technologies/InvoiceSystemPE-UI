import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { AccountSecurityApi } from '../../../core/services/api/account-security.api';
import { AuthService } from '../../../core/services/auth/auth.service';
import { ReauthenticationService } from '../../../core/services/auth/reauthentication.service';
import { errorsByField, errorMessage } from '../../../core/utils/api-errors';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';

import { TxPipe } from '../../../core/i18n/tx.pipe';
import { tx } from '../../../core/i18n/tx';
/** Código de la aplicación (6 dígitos) o de recuperación. */
const CODE = /^\s*(\d{3}\s*\d{3}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})\s*$/;

/**
 * Ventana global "Confirma que eres tú": se abre cuando una acción crítica la necesita (ver
 * `ReautenticacionService`). Pide la contraseña y, si la cuenta tiene verificación en dos pasos, el código. Al
 * confirmar, la acción que la pidió se repite sola; al cancelar, la acción no se hace.
 */
@Component({
  selector: 'app-reauthentication',
  imports: [TxPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [isOpen]="!!reauth.order()"
      (isOpenChange)="!$event && cancel()"
      [title]="'extra.confirm' | tx"
      [subtitle]="'extra.securityActionAsksPasswordAgain' | tx"
      width="sm"
    >
      <form
        id="form-reauthentication"
        class="flex flex-col gap-4"
        novalidate
        (submit)="confirm($event)"
      >
        <div class="ui-field">
          <label class="ui-label" for="reauth-password">{{ 'common.password2' | tx }}</label>
          <div class="ui-input-wrap">
            <app-icon name="lock" [size]="18" />
            <input
              id="reauth-password"
              class="ui-input pr-11"
              autocomplete="current-password"
              [type]="passwordView() ? 'text' : 'password'"
              [formControl]="form.controls.password"
              [class.is-invalid]="error('password')"
            />
            <button
              type="button"
              class="ui-input-action"
              [attr.aria-label]="passwordView() ? ('common.hidePassword' | tx) : ('common.showPassword' | tx)"
              [attr.aria-pressed]="passwordView()"
              (click)="passwordView.set(!passwordView())"
            >
              <app-icon [name]="passwordView() ? 'eye-off' : 'eye'" [size]="18" />
            </button>
          </div>
          @if (error('password'); as e) {
            <p class="ui-field-error">{{ e }}</p>
          }
        </div>
        @if (reauth.order()?.requiresCode) {
          <div class="ui-field">
            <label class="ui-label" for="reauth-code"
              >{{ 'common.codeFromAppRecoveryCode' | tx }}</label
            >
            <div class="ui-input-wrap">
              <app-icon name="key-round" [size]="18" />
              <input
                id="reauth-code"
                class="ui-input font-mono tracking-[0.2em]"
                autocomplete="one-time-code"
                spellcheck="false"
                maxlength="11"
                placeholder="000000"
                [formControl]="form.controls.code"
                [class.is-invalid]="error('code')"
              />
            </div>
            @if (error('code'); as e) {
              <p class="ui-field-error">{{ e }}</p>
            }
          </div>
        }
        @if (errorGeneral(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
          </div>
        }
      </form>
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn-ghost" (click)="cancel()">{{ 'common.cancel' | tx }}</button>
        <button
          type="submit"
          form="form-reauthentication"
          class="ui-btn ui-btn-primary"
          [disabled]="sending()"
        >
          @if (sending()) {
            <app-icon name="loader-circle" [size]="16" class="ui-spin" />
          }
          {{ 'shared.confirm' | tx }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReauthenticationComponent {
  protected readonly reauth = inject(ReauthenticationService);
  private readonly api = inject(AccountSecurityApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly passwordView = signal(false);
  protected readonly sending = signal(false);
  protected readonly attempted = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);
  private readonly errorsApi = signal<Record<string, string>>({});

  protected readonly form = this.fb.nonNullable.group({ password: [''], code: [''] });

  constructor() {
    // Cada vez que se abre: formulario limpio y el foco en la contraseña.
    effect(() => {
      if (this.reauth.order()) {
        this.form.reset();
        this.attempted.set(false);
        this.errorGeneral.set(null);
        this.errorsApi.set({});
        this.passwordView.set(false);
        queueMicrotask(() => document.getElementById('reauth-password')?.focus());
      }
    });
  }

  protected error(field: 'password' | 'code'): string | null {
    const api = this.errorsApi()[field];
    if (api) {
      return api;
    }
    if (!this.attempted()) {
      return null;
    }
    const value = this.form.controls[field].value;
    if (field === 'password') {
      return value === '' ? tx('common.enterPassword') : null;
    }
    if (value.trim() === '') {
      return tx('common.enterCodeFromAppRecovery');
    }
    return CODE.test(value) ? null : tx('common.checkCodeAppCodeHas');
  }

  protected confirm(event: Event): void {
    event.preventDefault();
    this.attempted.set(true);
    this.errorsApi.set({});
    this.errorGeneral.set(null);
    const requiresCode = !!this.reauth.order()?.requiresCode;
    if (this.sending() || this.error('password') || (requiresCode && this.error('code'))) {
      return;
    }
    const code = requiresCode
      ? this.form.controls.code.value.replace(/\s+/g, '').toUpperCase()
      : null;
    this.sending.set(true);
    this.api.reauthenticate(this.form.controls.password.value, code).subscribe({
      next: (token) => {
        this.sending.set(false);
        this.auth.replaceToken(token.accessToken, token.accessTokenExpires);
        this.reauth.finish(true);
      },
      error: (error: unknown) => {
        this.sending.set(false);
        const errors = errorsByField(error);
        if (errors['password'] || errors['code']) {
          this.errorsApi.set(errors);
          this.form.controls.code.reset();
        } else {
          this.errorGeneral.set(errorMessage(error));
        }
      },
    });
  }

  protected cancel(): void {
    if (this.reauth.order()) {
      this.reauth.finish(false);
    }
  }
}
