import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService, OutputReason, AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import {
  deletePreference,
  savePreference,
  readPreference,
} from '../../../../core/services/ui/storage';
import { ERROR_CODES, errorCode, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
/** Correo recordado en este navegador (solo si el usuario marca la casilla). */
const EMAIL_KEY = 'isp-email';

/**
 * Inicio de sesión (/auth/login). Errores en lenguaje claro: credenciales, bloqueo por intentos (423),
 * demasiadas peticiones (429) o sin conexión con el servidor. Si la cuenta tiene verificación en dos pasos, la
 * contraseña correcta lleva a /auth/two-factor (todavía sin sesión). Si la cuenta debe confirmar su correo, lleva a
 * confirmarlo con un código (se envía uno nuevo) y, al confirmarlo, entra sin volver a escribir la contraseña.
 */
@Component({
  selector: 'app-login',
  imports: [TxPipe, ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './login.component.html',
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Por qué se llegó aquí (cerró sesión o la sesión venció). Se muestra una sola vez. */
  protected readonly reason = signal<OutputReason | null>(this.auth.takeOutputReason());

  protected readonly paths = AUTH_PATHS;
  protected readonly passwordView = signal(false);
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly rememberedEmail = readPreference(EMAIL_KEY) ?? '';

  protected readonly form = this.fb.nonNullable.group({
    email: [this.rememberedEmail, [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [this.rememberedEmail !== ''],
  });

  /** Muestra el error de un campo solo después de intentar enviar o de salir del campo. */
  protected invalid(field: 'email' | 'password'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.sent());
  }

  protected enter(): void {
    this.sent.set(true);
    this.error.set(null);
    if (this.form.invalid || this.sending()) {
      return;
    }
    const { email, password, remember } = this.form.getRawValue();
    this.sending.set(true);
    this.auth.signIn({ email: email.trim(), password }).subscribe({
      next: (result) => {
        if (remember) {
          savePreference(EMAIL_KEY, email.trim());
        } else {
          deletePreference(EMAIL_KEY);
        }
        void this.router.navigateByUrl(
          result === 'secondFactor' ? AUTH_PATHS.secondFactor : this.auth.destinationAfterEnter(),
        );
      },
      error: (error: unknown) => {
        this.sending.set(false);
        if (errorCode(error) === ERROR_CODES.emailWithoutConfirm) {
          this.confirmEmail({ email: email.trim(), password });
          return;
        }
        this.error.set(errorMessage(error));
      },
    });
  }

  /**
   * La contraseña era correcta pero falta confirmar el correo: lleva a confirmarlo con un código nuevo (el correo va
   * en el estado de la navegación, nunca en la URL; la contraseña, solo en memoria en `AuthService`).
   */
  private confirmEmail(credentials: { email: string; password: string }): void {
    this.auth.rememberForConfirm(credentials, false);
    void this.router.navigateByUrl(AUTH_PATHS.confirmEmail, {
      state: { email: credentials.email, requestCode: true },
    });
  }
}
