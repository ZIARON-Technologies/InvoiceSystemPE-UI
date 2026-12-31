import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { PASSWORD_RULES, validPassword } from '../../../../core/utils/password-rules';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Cómo recibir la recuperación: un enlace o un código de 6 dígitos para escribir aquí mismo. */
type Method = 'link' | 'code';

function passwordRules(control: AbstractControl<string>): ValidationErrors | null {
  return validPassword(control.value ?? '') ? null : { rules: true };
}

/**
 * Recuperar contraseña (/auth/recovery). Se elige recibir un enlace o un código de 6 dígitos por correo; con el
 * código, la contraseña nueva se crea en esta misma pantalla (útil si el correo se lee en otro equipo). Por
 * seguridad el mensaje es el mismo exista o no el correo (la API no revela quién tiene cuenta).
 */
@Component({
  selector: 'app-recovery',
  imports: [TxPipe, ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './recovery.component.html',
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecoveryComponent {
  private readonly api = inject(AuthApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);

  /** Si no hay envío de correos se avisa que el enlace o código no llegará (si la consulta falla, no se avisa). */
  protected readonly activeEmail = toSignal(
    this.api.activeEmail().pipe(catchError(() => of(true))),
    { initialValue: true },
  );

  protected readonly paths = AUTH_PATHS;
  protected readonly rules = PASSWORD_RULES;

  protected readonly method = signal<Method>('link');
  protected readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  protected readonly sending = signal(false);
  protected readonly attempted = signal(false);
  protected readonly aSent = signal<string | null>(null);
  protected readonly error = signal(false);

  /** Paso 2 con código: código + contraseña nueva. */
  protected readonly reset = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*\d{3}\s*\d{3}\s*$/)]],
    newPassword: ['', [Validators.required, passwordRules]],
    confirmation: ['', Validators.required],
  });
  protected readonly passwordView = signal(false);
  protected readonly attemptedPassword = signal(false);
  protected readonly saving = signal(false);
  protected readonly completed = signal(false);
  protected readonly errorApi = signal<string | null>(null);
  private readonly newPassword = toSignal(this.reset.controls.newPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly met = computed(() =>
    this.rules.map((rule) => rule.meets(this.newPassword())),
  );

  protected invalid(): boolean {
    return this.email.invalid && (this.email.touched || this.attempted());
  }

  protected errorReset(field: 'code' | 'newPassword' | 'confirmation'): string | null {
    const control = this.reset.controls[field];
    if (!control.touched && !this.attemptedPassword()) {
      return null;
    }
    switch (field) {
      case 'code':
        return control.hasError('required')
          ? tx('auth.enterCodeWeSent')
          : control.invalid
            ? tx('common.codeHas6Digits')
            : null;
      case 'newPassword':
        return control.hasError('required')
          ? tx('auth.enterNewPassword')
          : control.invalid
            ? tx('common.passwordDoesNotMeetRules')
            : null;
      default:
        return control.hasError('required')
          ? tx('auth.repeatNewPassword')
          : control.value !== this.reset.controls.newPassword.value
            ? tx('common.passwordsDoNotMatch')
            : null;
    }
  }

  protected send(event: Event): void {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set(false);
    if (this.email.invalid || this.sending()) {
      return;
    }
    const destination = this.email.value.trim();
    this.sending.set(true);
    const request =
      this.method() === 'code'
        ? this.api.recoverPasswordWithCode(destination)
        : this.api.recoverPassword(destination);
    request.subscribe({
      next: () => {
        this.sending.set(false);
        this.aSent.set(destination);
        if (this.method() === 'code') {
          queueMicrotask(() => document.getElementById('code')?.focus());
        }
      },
      error: () => {
        this.sending.set(false);
        this.error.set(true);
      },
    });
  }

  /** Vuelve al primer paso para corregir el correo o pedir otro código. */
  protected otherTime(): void {
    this.aSent.set(null);
    this.reset.reset();
    this.attemptedPassword.set(false);
    this.errorApi.set(null);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.attemptedPassword.set(true);
    this.errorApi.set(null);
    const { code, newPassword, confirmation } = this.reset.getRawValue();
    const destination = this.aSent();
    if (this.reset.invalid || newPassword !== confirmation || this.saving() || !destination) {
      return;
    }
    const confirmed = await this.confirm.ask({
      title: tx('auth.saveNewPassword'),
      message: tx('auth.previousPasswordWillStopWorking2'),
      accept: tx('auth.yesSavePassword'),
    });
    if (!confirmed) {
      return;
    }
    this.saving.set(true);
    this.api.resetPasswordWithCode(destination, code.replace(/\s+/g, ''), newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.completed.set(true);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const errors = errorsByField(error);
        this.errorApi.set(errors['code'] ?? errors['newPassword'] ?? errorMessage(error));
      },
    });
  }
}
