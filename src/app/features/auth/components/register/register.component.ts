import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService, AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import {
  ERROR_CODES,
  errorCode,
  errorsByField,
  errorMessage,
} from '../../../../core/utils/api-errors';
import { PASSWORD_RULES, validPassword } from '../../../../core/utils/password-rules';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
type Field =
  | 'names'
  | 'paternalSurname'
  | 'maternalSurname'
  | 'email'
  | 'password'
  | 'confirmation'
  | 'accepts';

/** La contraseña cumple las reglas de la API (8 caracteres, una letra y un número). */
function passwordRules(control: AbstractControl<string>): ValidationErrors | null {
  return validPassword(control.value ?? '') ? null : { rules: true };
}

/**
 * Crear cuenta (/auth/register), primer paso del inicio. La API envía un código de 6 dígitos al correo: si debe
 * confirmarse antes de entrar (403 `correo-sin-confirmar`), se pasa a confirmarlo con las credenciales solo en memoria
 * (`AuthService.recordarParaConfirmar`) y, al confirmarlo, se entra y sigue el asistente de inicio (`authGuard` lleva a
 * registrar la empresa). Si se puede entrar de una vez, se entra. Ante otro error, se muestra la cuenta creada.
 */
@Component({
  selector: 'app-register',
  imports: [TxPipe, ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './register.component.html',
  host: { class: 'auth-card auth-card-ancha' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  protected readonly paths = AUTH_PATHS;
  protected readonly rules = PASSWORD_RULES;
  protected readonly passwordView = signal(false);
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  /** La cuenta se creó pero no se pudo entrar todavía: se muestra la confirmación con el enlace al login. */
  protected readonly createdAccount = signal(false);
  /** Mensaje de confirmación proporcionado por la API. */
  protected readonly recordMessage = signal('');
  /** Correo de la cuenta recién creada, solo para mostrar la confirmación. */
  protected readonly createdAccountEmail = signal('');
  protected readonly error = signal<string | null>(null);
  /** Errores por campo que devolvió la API (400). */
  protected readonly errorsApi = signal<Record<string, string>>({});
  /** El correo ya tiene una cuenta (409): se ofrece iniciar sesión o recuperar la contraseña. */
  protected readonly registeredEmail = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    names: ['', [Validators.required, Validators.maxLength(80)]],
    paternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    maternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, passwordRules]],
    confirmation: ['', Validators.required],
    accepts: [false, Validators.requiredTrue],
  });

  private readonly password = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  protected readonly met = computed(() => this.rules.map((r) => r.meets(this.password())));

  protected showError(field: Field): boolean {
    const control = this.form.controls[field];
    const local = control.invalid && (control.touched || this.sent());
    return local || !!this.errorsApi()[field] || (field === 'confirmation' && this.mismatch());
  }

  protected mismatch(): boolean {
    const { password, confirmation } = this.form.controls;
    return (
      confirmation.value !== '' &&
      password.value !== confirmation.value &&
      (confirmation.touched || this.sent())
    );
  }

  protected message(field: Field): string {
    const api = this.errorsApi()[field];
    if (api) {
      return api;
    }
    const control = this.form.controls[field];
    switch (field) {
      case 'names':
        return control.hasError('required') ? tx('common.enterFirstNames') : tx('common.maximum80Characters');
      case 'paternalSurname':
        return control.hasError('required') ? tx('auth.enterSurname') : tx('common.maximum80Characters');
      case 'maternalSurname':
        return control.hasError('required') ? tx('auth.enterSurname') : tx('common.maximum80Characters');
      case 'email':
        return control.hasError('required')
          ? tx('auth.enterEmail')
          : tx('auth.checkEmailExampleNameCompany');
      case 'password':
        return control.hasError('required') ? tx('auth.createPassword2') : tx('auth.doesNotMeetRulesYet');
      case 'confirmation':
        return control.hasError('required')
          ? tx('auth.repeatPassword2')
          : tx('common.passwordsDoNotMatch');
      case 'accepts':
        return tx('auth.acceptTermsContinue');
    }
  }

  /** Al corregir un campo, se quita el error que había devuelto la API. */
  protected clearErrorApi(field: Field): void {
    if (this.errorsApi()[field]) {
      this.errorsApi.update((errors) => {
        const rest = { ...errors };
        delete rest[field];
        return rest;
      });
    }
    if (field === 'email') {
      this.registeredEmail.set(false);
    }
  }

  protected register(): void {
    this.sent.set(true);
    this.error.set(null);
    this.registeredEmail.set(false);
    if (this.form.invalid || this.mismatch() || this.sending()) {
      return;
    }
    const { names, paternalSurname, maternalSurname, email, password } = this.form.getRawValue();
    this.sending.set(true);
    this.auth
      .register({
        names: names.trim(),
        paternalSurname: paternalSurname.trim(),
        maternalSurname: maternalSurname.trim(),
        email: email.trim(),
        password,
      })
      .subscribe({
        next: (response) => {
          const showConfirmation = () => {
            this.sending.set(false);
            this.recordMessage.set(response?.message || tx('auth.accountWasCreatedSuccessfully'));
            this.createdAccountEmail.set(email.trim());
            this.createdAccount.set(true);
          };
          const credentials = { email: email.trim(), password };
          this.auth.signIn(credentials).subscribe({
            next: (result) =>
              void this.router.navigateByUrl(
                result === 'secondFactor'
                  ? AUTH_PATHS.secondFactor
                  : this.auth.destinationAfterEnter(),
              ),
            error: (error: unknown) => {
              if (errorCode(error) !== ERROR_CODES.emailWithoutConfirm) {
                showConfirmation();
                return;
              }
              // La API ya envió el código al correo: se confirma y se entra sin volver a escribir la contraseña.
              this.auth.rememberForConfirm(credentials, true);
              void this.router.navigateByUrl(AUTH_PATHS.confirmEmail, {
                state: { email: credentials.email, sentCode: true },
              });
            },
          });
        },
        error: (error: unknown) => {
          this.sending.set(false);
          const byField = errorsByField(error);
          if (Object.keys(byField).length > 0) {
            this.errorsApi.set(byField);
            return;
          }
          if ((error as { status?: number }).status === 409) {
            this.registeredEmail.set(true);
            return;
          }
          this.error.set(errorMessage(error));
        },
      });
  }
}
