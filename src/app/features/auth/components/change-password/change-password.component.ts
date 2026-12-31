import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { MyProfileApi } from '../../../../core/services/api/my-profile.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError } from '../../../../core/utils/forms';
import { PASSWORD_RULES, validPassword } from '../../../../core/utils/password-rules';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
function passwordRules(control: AbstractControl<string>): ValidationErrors | null {
  return validPassword(control.value ?? '') ? null : { rules: true };
}

/**
 * Cambio obligatorio de la contraseña temporal (/auth/change-password). La persona entró con la clave
 * que le dio un administrador; hasta cambiarla, la API no le deja hacer nada más.
 */
@Component({
  selector: 'app-change-password',
  imports: [TxPipe, ReactiveFormsModule, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">{{ 'auth.createPassword' | tx }}</h1>
      <p class="auth-subtitle">
        {{ 'auth.hiSignedTemporaryPasswordCreate' | tx: { names: (auth.user()?.names) } }}
      </p>
    </div>

    <form class="flex flex-col gap-4" novalidate [formGroup]="form" (ngSubmit)="save()">
      <div class="ui-field">
        <label class="ui-label" for="current-password">{{ 'auth.temporaryPassword' | tx }}</label>
        <div class="ui-input-wrap">
          <app-icon name="key-round" [size]="18" />
          <input
            id="current-password"
            class="ui-input"
            formControlName="currentPassword"
            autocomplete="current-password"
            [type]="passwordView() ? 'text' : 'password'"
            [class.is-invalid]="error('currentPassword')"
          />
        </div>
        @if (error('currentPassword'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

      <div class="ui-field">
        <label class="ui-label" for="new-password">{{ 'common.newPassword' | tx }}</label>
        <div class="ui-input-wrap">
          <app-icon name="lock" [size]="18" />
          <input
            id="new-password"
            class="ui-input pr-11"
            formControlName="newPassword"
            autocomplete="new-password"
            [type]="passwordView() ? 'text' : 'password'"
            [class.is-invalid]="error('newPassword')"
            aria-describedby="password-rules"
          />
          <button
            type="button"
            class="ui-input-action"
            [attr.aria-label]="passwordView() ? ('common.hidePasswords' | tx) : ('common.showPasswords' | tx)"
            [attr.aria-pressed]="passwordView()"
            (click)="passwordView.set(!passwordView())"
          >
            <app-icon [name]="passwordView() ? 'eye-off' : 'eye'" [size]="18" />
          </button>
        </div>
        <ul class="ui-rules" id="password-rules">
          @for (rule of rules; track rule.text; let i = $index) {
            <li [class.is-ok]="met()[i]">
              <app-icon [name]="met()[i] ? 'circle-check' : 'circle'" [size]="15" />{{
                rule.text
              }}
            </li>
          }
        </ul>
        @if (error('newPassword'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

      <div class="ui-field">
        <label class="ui-label" for="confirmation">{{ 'common.repeatNewPassword' | tx }}</label>
        <div class="ui-input-wrap">
          <app-icon name="lock" [size]="18" />
          <input
            id="confirmation"
            class="ui-input"
            formControlName="confirmation"
            autocomplete="new-password"
            [type]="passwordView() ? 'text' : 'password'"
            [class.is-invalid]="error('confirmation')"
          />
        </div>
        @if (error('confirmation'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

      <button type="submit" class="ui-btn ui-btn-primary ui-btn-lg w-full" [disabled]="saving()">
        @if (saving()) {
          <app-icon name="loader-circle" [size]="18" class="ui-spin" />{{ 'common.saving' | tx }}
        } @else {
          {{ 'auth.saveContinue' | tx }} <app-icon name="arrow-right" [size]="18" />
        }
      </button>
    </form>

    <button
      type="button"
      class="ui-link self-center border-0 bg-transparent p-0 cursor-pointer"
      (click)="auth.signOut()"
    >
      {{ 'auth.leaveWithoutChanging' | tx }}
    </button>
  `,
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(MyProfileApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly rules = PASSWORD_RULES;
  protected readonly passwordView = signal(false);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, passwordRules]],
    confirmation: ['', Validators.required],
  });
  private readonly newPassword = toSignal(this.form.controls.newPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly met = computed(() =>
    this.rules.map((r) => r.meets(this.newPassword())),
  );

  protected error(field: 'currentPassword' | 'newPassword' | 'confirmation'): string | null {
    const { newPassword, confirmation } = this.form.controls;
    if (
      field === 'confirmation' &&
      confirmation.value !== '' &&
      newPassword.value !== confirmation.value &&
      (confirmation.touched || this.sent())
    ) {
      return tx('common.passwordsDoNotMatch');
    }
    return fieldError(this.form.controls[field], this.sent(), {
      required:
        field === 'currentPassword'
          ? tx('auth.enterTemporaryPassword')
          : tx('common.enterNewPassword'),
      rules: tx('common.passwordDoesNotMeetRules'),
    });
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    const { currentPassword, newPassword, confirmation } = this.form.getRawValue();
    if (this.form.invalid || newPassword !== confirmation || this.saving()) {
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.changePassword({ currentPassword, newPassword }));
      // Sesión nueva, ya sin la marca de contraseña temporal y con los permisos de su empresa.
      await firstValueFrom(this.auth.renew());
      this.toast.show(tx('auth.doneNowHaveOwnPassword'), 'ok');
      void this.router.navigateByUrl(this.auth.takeDestination());
    } catch (error) {
      this.saving.set(false);
      if (!applyErrorsApi(this.form, error)) {
        this.toast.show(errorMessage(error), 'err');
      }
    }
  }
}
