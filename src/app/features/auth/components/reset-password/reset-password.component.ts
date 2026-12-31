import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AUTH_PATHS } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { fragmentToken } from '../../../../core/utils/links';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { PASSWORD_RULES, validPassword } from '../../../../core/utils/password-rules';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
function passwordRules(control: AbstractControl<string>): ValidationErrors | null {
  return validPassword(control.value ?? '') ? null : { rules: true };
}

/** Restablece una contraseña usando el token del fragmento del enlace, que no viaja al servidor como URL. */
@Component({
  selector: 'app-reset-password',
  imports: [TxPipe, ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">{{ 'auth.createNewPassword' | tx }}</h1>
      <p class="auth-subtitle">{{ 'auth.chooseSecurePasswordSignAgain' | tx }}</p>
    </div>

    @if (invalidToken()) {
      <div class="ui-alert is-err" role="alert">
        <app-icon name="circle-alert" [size]="18" />
        <span>{{ 'auth.linkIncompleteRequestNewOne' | tx }}</span>
      </div>
    } @else if (completed()) {
      <div class="ui-alert is-ok" role="status">
        <app-icon name="circle-check" [size]="18" />
        <span><strong>{{ 'auth.passwordUpdated' | tx }}</strong> {{ 'auth.canNowSign' | tx }}</span>
      </div>
      <a [routerLink]="paths.login" class="ui-btn ui-btn-primary w-full"
        >{{ 'auth.sign2' | tx }} <app-icon name="arrow-right" [size]="18"
      /></a>
    } @else {
      <form class="flex flex-col gap-4" novalidate [formGroup]="form" (ngSubmit)="save()">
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
              [class.is-invalid]="newPasswordError()"
            />
            <button
              type="button"
              class="ui-input-action"
              [attr.aria-label]="passwordView() ? ('common.hidePassword' | tx) : ('common.showPassword' | tx)"
              (click)="passwordView.set(!passwordView())"
            >
              <app-icon [name]="passwordView() ? 'eye-off' : 'eye'" [size]="18" />
            </button>
          </div>
          <ul class="ui-rules">
            @for (rule of rules; track rule.text; let i = $index) {
              <li [class.is-ok]="met()[i]">
                <app-icon [name]="met()[i] ? 'circle-check' : 'circle'" [size]="15" />{{
                  rule.text
                }}
              </li>
            }
          </ul>
          @if (newPasswordError()) {
            <p class="ui-field-error">{{ newPasswordError() }}</p>
          }
        </div>
        <div class="ui-field">
          <label class="ui-label" for="confirmation">{{ 'common.repeatNewPassword' | tx }}</label>
          <div class="ui-input-wrap">
            <app-icon name="lock" [size]="18" /><input
              id="confirmation"
              class="ui-input"
              formControlName="confirmation"
              autocomplete="new-password"
              [type]="passwordView() ? 'text' : 'password'"
              [class.is-invalid]="confirmationError()"
            />
          </div>
          @if (confirmationError()) {
            <p class="ui-field-error">{{ confirmationError() }}</p>
          }
        </div>
        @if (errorApi(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="18" /><span>{{ message }}</span>
          </div>
        }
        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="saving()"
        >
          @if (saving()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />{{ 'common.saving' | tx }}
          } @else {
            {{ 'auth.savePassword' | tx }} <app-icon name="arrow-right" [size]="18" />
          }
        </button>
      </form>
    }
    @if (!completed()) {
      <a [routerLink]="paths.login" class="ui-link self-start">{{ 'auth.signAgain' | tx }}</a>
    }
  `,
  host: { class: 'auth-card flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AuthApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);

  protected readonly paths = AUTH_PATHS;
  protected readonly rules = PASSWORD_RULES;
  protected readonly passwordView = signal(false);
  protected readonly sent = signal(false);
  protected readonly saving = signal(false);
  protected readonly completed = signal(false);
  protected readonly invalidToken = signal(false);
  protected readonly errorApi = signal<string | null>(null);
  private readonly token = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    newPassword: ['', [Validators.required, passwordRules]],
    confirmation: ['', Validators.required],
  });
  private readonly newPassword = toSignal(this.form.controls.newPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly met = computed(() =>
    this.rules.map((rule) => rule.meets(this.newPassword())),
  );

  constructor() {
    this.route.fragment.pipe(take(1)).subscribe((fragment) => {
      const token = fragmentToken(fragment);
      this.token.set(token);
      this.invalidToken.set(!token);
    });
  }

  protected newPasswordError(): string | null {
    const control = this.form.controls.newPassword;
    return control.invalid && (control.touched || this.sent())
      ? control.hasError('required')
        ? tx('auth.enterNewPassword')
        : tx('common.passwordDoesNotMeetRules')
      : null;
  }

  protected confirmationError(): string | null {
    const { newPassword, confirmation } = this.form.controls;
    if (!confirmation.touched && !this.sent()) return null;
    if (confirmation.hasError('required')) return tx('auth.repeatNewPassword');
    return confirmation.value !== newPassword.value ? tx('common.passwordsDoNotMatch') : null;
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    this.errorApi.set(null);
    const { newPassword, confirmation } = this.form.getRawValue();
    if (this.form.invalid || newPassword !== confirmation || this.saving() || !this.token())
      return;
    const confirmed = await this.confirm.ask({
      title: tx('auth.saveNewPassword'),
      message: tx('auth.previousPasswordWillStopWorking'),
      accept: tx('auth.yesSavePassword'),
    });
    if (!confirmed) return;

    this.saving.set(true);
    this.api.resetPassword(this.token()!, newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.completed.set(true);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const errors = errorsByField(error);
        this.errorApi.set(errors['token'] ?? errors['newPassword'] ?? errorMessage(error));
      },
    });
  }
}
