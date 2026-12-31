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

import { UserProfile } from '../../../../core/models/my-profile.model';
import { MyProfileApi } from '../../../../core/services/api/my-profile.api';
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

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
import { currentLanguage, switchLanguage } from '../../../../core/i18n/language';
import { LanguageOption, UiTextService } from '../../../../core/i18n/ui-text.service';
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
  imports: [TxPipe, 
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
  private readonly api = inject(MyProfileApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly texts = inject(UiTextService);

  protected readonly profile = signal<UserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly saving = signal(false);
  protected readonly sentData = signal(false);
  protected readonly data = this.fb.nonNullable.group({
    names: ['', [Validators.required, Validators.maxLength(80)]],
    paternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    maternalSurname: ['', [Validators.required, Validators.maxLength(80)]],
    phone: ['', Validators.pattern(PHONE)],
    language: [currentLanguage()],
  });
  /** Languages offered by the API. */
  protected readonly languages = signal<LanguageOption[]>([]);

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
    const p = this.profile();
    return p ? initial(fullName(p)) : '';
  });

  constructor() {
    this.texts.languages().then(
      (languages) => this.languages.set(languages),
      () => this.languages.set([]),
    );
    this.api.get().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.data.reset({
          names: profile.names,
          paternalSurname: profile.paternalSurname,
          maternalSurname: profile.maternalSurname,
          phone: profile.phone ?? '',
          language: profile.language || currentLanguage(),
        });
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error, tx('my-profile.weCouldNotLoadDetails')));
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
          ? tx('common.enterFirstNames')
          : field === 'paternalSurname'
            ? tx('my-profile.enterPaternalSurname')
            : tx('my-profile.enterMaternalSurname'),
      maxlength: tx('common.maximum80Characters'),
      pattern: tx('my-profile.enterNumbersOnlyMayStart'),
    });
  }

  protected passwordError(field: 'currentPassword' | 'newPassword' | 'confirmation'): string | null {
    if (field === 'confirmation' && this.mismatch()) {
      return tx('common.passwordsDoNotMatch');
    }
    return fieldError(this.password.controls[field], this.passwordSent(), {
      required:
        field === 'currentPassword'
          ? tx('my-profile.enterCurrentPassword')
          : field === 'newPassword'
            ? tx('common.enterNewPassword')
            : tx('my-profile.enterNewPasswordAgain'),
      rules: tx('common.passwordDoesNotMeetRules'),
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
    const { names, paternalSurname, maternalSurname, phone, language } = this.data.getRawValue();
    const confirmed = await this.confirm.ask({
      title: tx('my-profile.saveDetails'),
      message: tx('my-profile.namePhoneWillUpdated'),
      accept: tx('common.yesSave'),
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
        language,
      })
      .subscribe({
        next: (profile) => {
          this.profile.set(profile);
          this.auth.updateUser({
            names: profile.names,
            paternalSurname: profile.paternalSurname,
            maternalSurname: profile.maternalSurname,
          });
          this.data.markAsPristine();
          this.saving.set(false);
          // A new language reloads the page so every text changes.
          switchLanguage(profile.language);
          this.toast.show(tx('my-profile.weSavedDetails'), 'ok');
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
      title: tx('my-profile.changePassword'),
      message: tx('my-profile.willSignedOutOtherDevices'),
      accept: tx('my-profile.yesChange'),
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
          tx('my-profile.changedPasswordWeSignedOut'),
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
