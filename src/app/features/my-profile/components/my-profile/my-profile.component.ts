import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';

import { UserRole } from '../../../../core/models/my-profile.model';
import { RoleApi } from '../../../../core/services/api/my-profile.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { PASSWORD_RULES, validPassword } from '../../../../core/utils/password-rules';
import { initial, fullName } from '../../../../core/utils/text';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { AccountActivityComponent } from '../account-activity/account-activity.component';
import { AccountSecurityComponent } from '../account-security/account-security.component';

const PHONE = /^\+?[0-9 ()-]{6,20}$/;

function passwordRules(control: AbstractControl<string>): ValidationErrors | null {
  return validPassword(control.value ?? '') ? null : { rules: true };
}

/**
 * Mi perfil: nombres, apellido paterno y materno, y teléfono, y cambio de contraseña. El correo es el usuario de inicio
 * de sesión y no se cambia aquí. No se piden DNI ni dirección: en los comprobantes van los datos de
 * la empresa y del cliente, no los de quien los emite. Debajo, el centro de seguridad de la cuenta
 * (correo confirmado, verificación en dos pasos, códigos de recuperación y celular).
 */
@Component({
  selector: 'app-my-profile',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    IconComponent,
    AccountSecurityComponent,
    AccountActivityComponent,
  ],
  templateUrl: './my-profile.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyProfileComponent {
  private readonly api = inject(RoleApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly role = signal<UserRole | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly saving = signal(false);
  protected readonly sentData = signal(false);
  protected readonly data = this.fb.nonNullable.group({
    names: ['', [Validators.required, Validators.maxLength(80)]],
    paternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    maternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    phone: ['', Validators.pattern(PHONE)],
  });

  protected readonly changing = signal(false);
  protected readonly passwordSent = signal(false);
  protected readonly passwordView = signal(false);
  protected readonly rules = PASSWORD_RULES;
  protected readonly password = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, passwordRules]],
    confirmation: ['', Validators.required],
  });
  private readonly newPassword = toSignal(this.password.controls.newPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly met = computed(() =>
    this.rules.map((r) => r.meets(this.newPassword())),
  );

  protected readonly initial = computed(() => {
    const p = this.role();
    return p ? initial(fullName(p)) : '';
  });

  constructor() {
    this.api.get().subscribe({
      next: (role) => {
        this.role.set(role);
        this.data.reset({
          names: role.names,
          paternalSurname: role.paternalSurname,
          maternalSurname: role.maternalSurname,
          phone: role.phone ?? '',
        });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error, 'No pudimos cargar tus datos.'));
        this.loading.set(false);
      },
    });
  }

  protected error(
    field: 'names' | 'paternalSurname' | 'maternalSurname' | 'phone',
  ): string | null {
    return fieldError(this.data.controls[field], this.sentData(), {
      required:
        field === 'names'
          ? 'Escribe tus nombres.'
          : field === 'paternalSurname'
            ? 'Escribe tu apellido paterno.'
            : 'Escribe tu apellido materno.',
      maxlength: 'Máximo 80 caracteres.',
      pattern: 'Escribe solo números (puede empezar con +). Ejemplo: 987 654 321',
    });
  }

  protected passwordError(field: 'currentPassword' | 'newPassword' | 'confirmation'): string | null {
    if (field === 'confirmation' && this.mismatch()) {
      return 'Las contraseñas no coinciden.';
    }
    return fieldError(this.password.controls[field], this.passwordSent(), {
      required:
        field === 'currentPassword'
          ? 'Escribe tu contraseña actual.'
          : field === 'newPassword'
            ? 'Escribe la contraseña nueva.'
            : 'Vuelve a escribir la contraseña nueva.',
      rules: 'La contraseña aún no cumple las reglas.',
    });
  }

  protected mismatch(): boolean {
    const { newPassword, confirmation } = this.password.controls;
    return (
      confirmation.value !== '' &&
      newPassword.value !== confirmation.value &&
      (confirmation.touched || this.passwordSent())
    );
  }

  protected async saveData(): Promise<void> {
    this.sentData.set(true);
    if (this.data.invalid || this.saving()) {
      return;
    }
    const { names, paternalSurname, maternalSurname, phone } = this.data.getRawValue();
    const confirmed = await this.confirm.ask({
      title: '¿Guardar tus datos?',
      message: 'Se actualizarán tu nombre y tu teléfono.',
      accept: 'Sí, guardar',
    });
    if (!confirmed) {
      return;
    }
    this.saving.set(true);
    this.api
      .update({
        names: names.trim(),
        paternalSurname: paternalSurname.trim(),
        maternalSurname: maternalSurname.trim(),
        phone: nullOText(phone),
      })
      .subscribe({
        next: (role) => {
          this.role.set(role);
          this.auth.updateUser({
            names: role.names,
            paternalSurname: role.paternalSurname,
            maternalSurname: role.maternalSurname,
          });
          this.data.markAsPristine();
          this.saving.set(false);
          this.toast.show('Guardamos tus datos.', 'ok');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (!applyErrorsApi(this.data, error)) {
            this.toast.show(errorMessage(error), 'err');
          }
        },
      });
  }

  protected async changePassword(): Promise<void> {
    this.passwordSent.set(true);
    if (this.password.invalid || this.mismatch() || this.changing()) {
      return;
    }
    const { currentPassword, newPassword } = this.password.getRawValue();
    const confirmed = await this.confirm.ask({
      title: '¿Cambiar tu contraseña?',
      message: 'Se cerrará tu sesión en los demás equipos.',
      accept: 'Sí, cambiar',
    });
    if (!confirmed) {
      return;
    }
    this.changing.set(true);
    this.api.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.changing.set(false);
        this.passwordSent.set(false);
        this.password.reset();
        this.auth.hidePasswordReminder();
        this.toast.show(
          'Cambiaste tu contraseña. Cerramos tu sesión en los demás equipos.',
          'ok',
        );
      },
      error: (error: unknown) => {
        this.changing.set(false);
        if (!applyErrorsApi(this.password, error)) {
          this.toast.show(errorMessage(error), 'err');
        }
      },
    });
  }
}
