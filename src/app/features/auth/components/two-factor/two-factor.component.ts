import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { APP_NAME } from '../../../../core/config/app.constants';
import { VerificationChannel, CHANNEL_NAME } from '../../../../core/models/account-security.model';
import { AuthService, AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import { ERROR_CODES, errorCode, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Código de la aplicación: 6 dígitos (se ignoran espacios). */
const APP_CODE = /^\d{6}$/;
/** Código de recuperación: 10 letras y números, con o sin guion. */
const RECOVERY_CODE = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/**
 * Segundo paso del inicio de sesión (/auth/two-factor). La contraseña ya se validó, pero todavía no hay sesión:
 * se pide el código de 6 dígitos de la aplicación autenticadora o, si no se tiene el teléfono, un código de
 * recuperación. El código de 6 dígitos se envía solo al completarse (como en los bancos). Si el paso vence o se
 * agotan los intentos, se vuelve a pedir la contraseña. Con un celular verificado (y proveedor configurado), se
 * puede pedir una vez un código de respaldo por mensaje de texto o llamada.
 */
@Component({
  selector: 'app-two-factor',
  imports: [TxPipe, ReactiveFormsModule, RouterLink, IconComponent, DatePipe],
  template: `
    <div>
      <span class="ui-kpi-icon mb-3"><app-icon name="shield-check" [size]="20" /></span>
      <h1 class="auth-title">{{ 'common.twoStepVerification' | tx }}</h1>
      <p class="auth-subtitle">
        @if (withRecovery()) {
          {{ 'auth.enterOneRecoveryCodesSaved' | tx }}
        } @else {
          {{ 'auth.openAuthenticatorAppMicrosoftAuthenticator' | tx: { appName: (appName) } }}
        }
      </p>
    </div>

    @if (expired(); as message) {
      <div class="ui-alert is-warn" role="alert">
        <app-icon name="clock-3" [size]="17" />
        <span>{{ message }}</span>
      </div>
      <button type="button" class="ui-btn ui-btn-primary ui-btn-lg w-full" (click)="goBack()">
        <app-icon name="arrow-left" [size]="18" />{{ 'auth.signAgain' | tx }}
      </button>
    } @else {
      <form class="flex flex-col gap-4" novalidate (submit)="verify($event)">
        <div class="ui-field">
          <label class="ui-label" for="code">
            {{ withRecovery() ? ('auth.recoveryCode' | tx) : ('common.n6DigitCode' | tx) }}
          </label>
          <div class="ui-input-wrap">
            <app-icon [name]="withRecovery() ? 'key-round' : 'lock'" [size]="18" />
            @if (withRecovery()) {
              <input
                id="code"
                class="ui-input font-mono tracking-wider uppercase"
                placeholder="ABCDE-12345"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                maxlength="11"
                [formControl]="code"
                [class.is-invalid]="fieldError()"
                [attr.aria-invalid]="!!fieldError()"
                [attr.aria-describedby]="fieldError() ? 'code-error' : 'code-help'"
              />
            } @else {
              <input
                id="code"
                class="ui-input font-mono text-lg tracking-[0.35em]"
                placeholder="000000"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                [formControl]="code"
                [class.is-invalid]="fieldError()"
                [attr.aria-invalid]="!!fieldError()"
                [attr.aria-describedby]="fieldError() ? 'code-error' : 'code-help'"
                (input)="onWrite()"
              />
            }
          </div>
          @if (fieldError(); as e) {
            <p class="ui-field-error" id="code-error">{{ e }}</p>
          } @else if (expires(); as hour) {
            <p class="ui-field-help" id="code-help">
              {{ 'auth.securityStepExpires' | tx: { hour: (hour | date: 'HH:mm') } }}
            </p>
          }
        </div>

        @if (error(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" />
            <span>{{ message }}</span>
          </div>
        }

        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="sending()"
        >
          @if (sending()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />
            {{ 'auth.verifying' | tx }}
          } @else {
            {{ 'auth.verifySign' | tx }}
            <app-icon name="arrow-right" [size]="18" />
          }
        </button>
      </form>

      <button type="button" class="ui-link self-start text-left" (click)="changeMode()">
        {{
          withRecovery()
            ? ('auth.useCodeFromMyApp' | tx)
            : ('auth.donTHavePhoneUse' | tx)
        }}
      </button>

      @if (auth.mobileSecondFactor(); as celular) {
        @if (sentMobile()) {
          <div class="ui-alert is-info" role="status">
            <app-icon name="phone" [size]="17" />
            <span
              >{{ 'auth.weSentCodePhoneEnter' | tx: { phone: (celular.phone) } }}</span
            >
          </div>
        } @else {
          <div class="flex flex-col gap-2">
            <span class="text-sm text-muted"
              >{{ 'auth.withoutAppGetCodePhone' | tx: { phone: (celular.phone) } }}</span
            >
            <div class="flex flex-wrap gap-2">
              @for (channel of celular.channels; track channel) {
                <button
                  type="button"
                  class="ui-btn ui-btn-ghost ui-btn-sm"
                  [disabled]="requestingMobile()"
                  (click)="requestOnMobile(channel)"
                >
                  <app-icon name="phone" [size]="16" />{{ channelName[channel] }}
                </button>
              }
            </div>
          </div>
        }
      }
    }

    @if (!expired()) {
      <a
        [routerLink]="paths.login"
        class="ui-link inline-flex items-center gap-1.5 self-start"
        (click)="auth.discardSecondFactor()"
      >
        <app-icon name="arrow-left" [size]="16" />
        {{ 'auth.signAgain' | tx }}
      </a>
    }
  `,
  host: { class: 'auth-card flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TwoFactorComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly paths = AUTH_PATHS;
  protected readonly appName = APP_NAME;
  protected readonly code = new FormControl('', { nonNullable: true });
  protected readonly withRecovery = signal(false);
  protected readonly sending = signal(false);
  protected readonly attempted = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Mensaje cuando el paso ya no sirve (venció, intentos agotados o cuenta bloqueada). */
  protected readonly expired = signal<string | null>(null);
  protected readonly expires = signal(this.auth.secondFactorExpires());
  protected readonly channelName = CHANNEL_NAME;
  /** El código de respaldo al celular se pide una sola vez por intento. */
  protected readonly sentMobile = signal(false);
  protected readonly requestingMobile = signal(false);

  /** Respaldo: un código al celular verificado (mensaje de texto o llamada). Se escribe en el mismo campo. */
  protected requestOnMobile(channel: VerificationChannel): void {
    if (this.requestingMobile()) {
      return;
    }
    this.requestingMobile.set(true);
    this.error.set(null);
    this.auth.requestCodeOnMobile(channel).subscribe({
      next: () => {
        this.requestingMobile.set(false);
        this.sentMobile.set(true);
        if (this.withRecovery()) {
          this.changeMode();
        } else {
          queueMicrotask(() => document.getElementById('code')?.focus());
        }
      },
      error: (error: unknown) => {
        this.requestingMobile.set(false);
        if (errorCode(error) === ERROR_CODES.expiredChallenge) {
          this.auth.discardSecondFactor();
          this.expired.set(errorMessage(error));
          return;
        }
        this.error.set(errorMessage(error));
      },
    });
  }

  protected fieldError(): string | null {
    if (!this.attempted()) {
      return null;
    }
    const value = this.normalized();
    if (value === '') {
      return this.withRecovery()
        ? tx('auth.enterOneRecoveryCodes')
        : tx('auth.enter6DigitCode');
    }
    if (this.withRecovery()) {
      return RECOVERY_CODE.test(value)
        ? null
        : tx('auth.recoveryCodeHas10Letters');
    }
    return APP_CODE.test(value) ? null : tx('common.codeHas6Digits');
  }

  /** Al completar los 6 dígitos se verifica sin pulsar el botón. */
  protected onWrite(): void {
    this.error.set(null);
    if (APP_CODE.test(this.normalized()) && !this.sending()) {
      this.send();
    }
  }

  protected changeMode(): void {
    this.withRecovery.update((value) => !value);
    this.code.reset();
    this.attempted.set(false);
    this.error.set(null);
    queueMicrotask(() => document.getElementById('code')?.focus());
  }

  protected verify(event: Event): void {
    event.preventDefault();
    this.send();
  }

  protected goBack(): void {
    this.auth.discardSecondFactor();
    void this.router.navigate([AUTH_PATHS.login]);
  }

  private send(): void {
    this.attempted.set(true);
    this.error.set(null);
    if (this.fieldError() || this.sending()) {
      return;
    }
    this.sending.set(true);
    this.auth.verifySecondFactor(this.normalized()).subscribe({
      next: () => void this.router.navigateByUrl(this.auth.destinationAfterEnter()),
      error: (error: unknown) => {
        this.sending.set(false);
        const blocked = error instanceof HttpErrorResponse && error.status === 423;
        if (blocked || errorCode(error) === ERROR_CODES.expiredChallenge) {
          this.auth.discardSecondFactor();
          this.expired.set(errorMessage(error));
          return;
        }
        this.error.set(errorMessage(error));
        this.code.reset();
        this.attempted.set(false);
        queueMicrotask(() => document.getElementById('code')?.focus());
      },
    });
  }

  private normalized(): string {
    const value = this.code.value.replace(/\s+/g, '');
    return this.withRecovery() ? value.toUpperCase() : value;
  }
}
