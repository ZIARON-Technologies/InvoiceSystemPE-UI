import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService, AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import { fragmentToken } from '../../../../core/utils/links';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Código de 6 dígitos (se aceptan espacios). */
const CODE = /^\s*\d{3}\s*\d{3}\s*$/;

/**
 * Estado que llega al crear la cuenta (`codigoEnviado`: la API ya envió el código) o al intentar entrar sin haber
 * confirmado el correo (`pedirCodigo`: se pide uno nuevo al abrir).
 */
interface NavigationStatus {
  email?: string;
  sentCode?: boolean;
  requestCode?: boolean;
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
        @if (mode() === 'code' && aSent(); as destination) {
          Te enviamos un código de 6 dígitos a <strong class="text-text">{{ destination }}</strong>.
          Cópialo del correo y pégalo aquí.
        } @else if (mode() === 'code') {
          Te enviaremos un código de 6 dígitos para comprobar que el correo es tuyo.
        } @else {
          Estamos validando que esta dirección te pertenece.
        }
      </p>
    </div>

    @if (confirmed()) {
      <div class="ui-alert is-ok" role="status">
        <app-icon name="circle-check" [size]="18" />
        <span><strong>Correo confirmado.</strong> Ya puedes ingresar al sistema.</span>
      </div>
      <a [routerLink]="paths.login" class="ui-btn ui-btn-primary w-full">
        Iniciar sesión <app-icon name="arrow-right" [size]="18" />
      </a>
    } @else if (mode() === 'link') {
      @if (loading()) {
        <div class="ui-alert is-info" role="status">
          <app-icon name="loader-circle" [size]="18" class="ui-spin" />
          <span>Confirmando tu correo…</span>
        </div>
      } @else if (error(); as message) {
        <div class="ui-alert is-err" role="alert">
          <app-icon name="circle-alert" [size]="18" />
          <span>{{ message }}</span>
        </div>
        <button type="button" class="ui-btn ui-btn-primary w-full" (click)="useCode()">
          Confirmar con un código <app-icon name="key-round" [size]="18" />
        </button>
        <a [routerLink]="paths.login" class="ui-btn ui-btn-ghost w-full">Volver a iniciar sesión</a>
      }
    } @else {
      <form class="flex flex-col gap-4" novalidate [formGroup]="form" (submit)="send($event)">
        <div class="ui-field" [hidden]="aSent()">
          <label class="ui-label" for="correo">Correo electrónico</label>
          <div class="ui-input-wrap">
            <app-icon name="mail" [size]="18" />
            <input
              id="correo"
              type="email"
              class="ui-input"
              formControlName="email"
              autocomplete="username"
              autocapitalize="off"
              spellcheck="false"
              placeholder="nombre@empresa.pe"
              [class.is-invalid]="fieldError('email')"
            />
          </div>
          @if (fieldError('email'); as e) {
            <p class="ui-field-error">{{ e }}</p>
          }
        </div>

        @if (aSent(); as destination) {
          <div class="ui-alert is-info" role="status">
            <app-icon name="mail" [size]="17" />
            <span
              >¿No te llegó? Revisa la carpeta de correo no deseado o pide otro código.
              <button type="button" class="ui-link" (click)="changeEmail()">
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
                formControlName="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="000000"
                maxlength="7"
                [class.is-invalid]="fieldError('code')"
                (input)="onWriteCode()"
              />
            </div>
            @if (fieldError('code'); as e) {
              <p class="ui-field-error">{{ e }}</p>
            } @else {
              <p class="ui-field-help">
                Al completar los 6 dígitos se confirma solo. Vence en unos minutos.
              </p>
            }
          </div>
        }

        @if (error(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
          </div>
        }

        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="loading()"
        >
          @if (loading()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />
          } @else {
            <app-icon [name]="aSent() ? 'circle-check' : 'send'" [size]="18" />
          }
          {{ aSent() ? 'Confirmar correo' : 'Enviarme un código' }}
        </button>
        @if (aSent()) {
          <button
            type="button"
            class="ui-btn ui-btn-ghost w-full"
            [disabled]="loading()"
            (click)="requestCode()"
          >
            <app-icon name="rotate-ccw" [size]="17" />Enviar otro código
          </button>
        }
      </form>
      <p class="m-0 text-center text-muted">
        <a [routerLink]="paths.login" class="ui-link">Volver a iniciar sesión</a>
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

  protected readonly paths = AUTH_PATHS;
  protected readonly mode = signal<'link' | 'code'>('link');
  protected readonly loading = signal(false);
  protected readonly confirmed = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aSent = signal<string | null>(null);
  protected readonly attempted = signal(false);
  private readonly errorsApi = signal<Record<string, string>>({});

  private readonly status = (history.state as NavigationStatus | null) ?? {};

  protected readonly form = this.fb.nonNullable.group({
    email: [this.status.email ?? '', [Validators.required, Validators.email]],
    code: [''],
  });

  constructor() {
    // Las credenciales en memoria solo sirven mientras se confirma en esta pantalla.
    inject(DestroyRef).onDestroy(() => this.auth.forgetForConfirm());
    this.route.fragment.pipe(take(1)).subscribe((fragment) => {
      const token = fragmentToken(fragment);
      if (token) {
        this.confirmLink(token);
        return;
      }
      this.useCode();
      const email = this.form.controls.email.value.trim();
      if (email && this.status.sentCode) {
        this.aSent.set(email);
        queueMicrotask(() => document.getElementById('code')?.focus());
      } else if (email && this.status.requestCode) {
        this.requestCode();
      }
    });
  }

  /** Al pegar o completar los 6 dígitos, confirma sin pulsar el botón. */
  protected onWriteCode(): void {
    if (this.errorsApi()['code']) {
      this.errorsApi.set({});
    }
    if (this.form.controls.code.value.replace(/\D/g, '').length === 6 && !this.loading()) {
      this.confirmCode();
    }
  }

  /** Vuelve a pedir el correo (por ejemplo, si se escribió mal). */
  protected changeEmail(): void {
    this.aSent.set(null);
    this.error.set(null);
    this.errorsApi.set({});
    this.form.controls.code.reset();
    queueMicrotask(() => document.getElementById('email')?.focus());
  }

  protected useCode(): void {
    this.mode.set('code');
    this.error.set(null);
    queueMicrotask(() => document.getElementById('email')?.focus());
  }

  protected fieldError(field: 'email' | 'code'): string | null {
    const api = this.errorsApi()[field];
    if (api) {
      return api;
    }
    if (!this.attempted()) {
      return null;
    }
    const control = this.form.controls[field];
    if (field === 'email') {
      return control.hasError('required')
        ? 'Escribe tu correo.'
        : control.hasError('email')
          ? 'Ese correo no parece válido. Ejemplo: nombre@empresa.pe'
          : null;
    }
    if (control.value.trim() === '') {
      return 'Escribe el código de 6 dígitos que te llegó.';
    }
    return CODE.test(control.value) ? null : 'El código tiene 6 dígitos.';
  }

  /** Primero pide el código; con el código ya pedido, confirma. */
  protected send(event: Event): void {
    event.preventDefault();
    if (this.aSent()) {
      this.confirmCode();
    } else {
      this.requestCode();
    }
  }

  protected requestCode(): void {
    this.attempted.set(true);
    this.errorsApi.set({});
    this.error.set(null);
    if (this.loading() || this.fieldError('email')) {
      return;
    }
    const email = this.form.controls.email.value.trim();
    this.loading.set(true);
    this.api.requestConfirmationCode(email).subscribe({
      next: () => {
        this.loading.set(false);
        this.aSent.set(email);
        this.attempted.set(false);
        this.form.controls.code.reset();
        queueMicrotask(() => document.getElementById('code')?.focus());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(errorMessage(error));
      },
    });
  }

  private confirmCode(): void {
    this.attempted.set(true);
    this.errorsApi.set({});
    this.error.set(null);
    if (this.loading() || this.fieldError('email') || this.fieldError('code')) {
      return;
    }
    this.loading.set(true);
    const email = this.form.controls.email.value.trim();
    const code = this.form.controls.code.value.replace(/\s+/g, '');
    this.api.confirmEmailWithCode(email, code).subscribe({
      next: () => this.enterOShowConfirmed(email),
      error: (error: unknown) => {
        this.loading.set(false);
        const errors = errorsByField(error);
        if (errors['code']) {
          this.errorsApi.set(errors);
          this.form.controls.code.reset();
        } else {
          this.error.set(errorMessage(error));
        }
      },
    });
  }

  /** Con las credenciales en memoria entra de una vez; si no, muestra que ya puede iniciar sesión. */
  private enterOShowConfirmed(email: string): void {
    const enter = this.auth.enterAfterConfirm(email);
    if (!enter) {
      this.loading.set(false);
      this.confirmed.set(true);
      return;
    }
    enter.subscribe({
      next: (result) =>
        void this.router.navigateByUrl(
          result === 'secondFactor' ? AUTH_PATHS.secondFactor : this.auth.destinationAfterEnter(),
        ),
      error: () => {
        this.loading.set(false);
        this.confirmed.set(true);
      },
    });
  }

  private confirmLink(token: string): void {
    this.loading.set(true);
    this.api.confirmEmail(token).subscribe({
      next: () => {
        this.loading.set(false);
        this.confirmed.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(`${errorMessage(error)} Puedes confirmarlo con un código de 6 dígitos.`);
      },
    });
  }
}
