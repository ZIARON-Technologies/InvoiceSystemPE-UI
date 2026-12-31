import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';

import { APP_NAME } from '../../../../core/config/app.constants';
import {
  RecoveryCodes,
  MfaSettings,
  SecurityStatus,
} from '../../../../core/models/account-security.model';
import { AccountSecurityApi } from '../../../../core/services/api/account-security.api';
import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { downloadText } from '../../../../core/utils/files';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { VerifyContactComponent } from '../verify-contact/verify-contact.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Código de 6 dígitos de la aplicación (se aceptan espacios). */
const APP_CODE = /^\s*\d{3}\s*\d{3}\s*$/;
/** Código de la aplicación o de recuperación (para desactivar). */
const RECOVERY_O_APP_CODE = /^\s*(\d{3}\s*\d{3}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})\s*$/;
/** Con pocos códigos de recuperación se sugiere generar nuevos. */
const FEW_CODES = 3;

/** Qué muestra la ventana de verificación en dos pasos. */
type Step = 'qr' | 'regenerate' | 'deactivate' | 'codes';

/**
 * Centro de seguridad de la cuenta (Mi perfil y configuración guiada). Muestra el correo confirmado (con enlace o
 * código), la verificación en dos pasos, los códigos de recuperación y el celular (respaldo por mensaje de texto o
 * llamada cuando haya proveedor). Todo es
 * opcional: se recomienda, nunca se exige. Activar, generar códigos y desactivar se confirman antes de llamar
 * a la API; los códigos de recuperación se muestran una sola vez (copiar o descargar .txt).
 */
@Component({
  selector: 'app-account-security',
  imports: [TxPipe, 
    ReactiveFormsModule,
    DatePipe,
    IconComponent,
    ModalComponent,
    VerifyContactComponent,
  ],
  templateUrl: './account-security.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountSecurityComponent {
  private readonly api = inject(AccountSecurityApi);
  private readonly authApi = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  /** Texto de la cabecera; en la configuración guiada se presenta como paso recomendado. */
  readonly subtitle = input(
    tx('my-profile.recommendedProtectsAccountEvenIf'),
  );

  protected readonly appName = APP_NAME;
  protected readonly status = signal<SecurityStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly resending = signal(false);

  protected readonly window = signal(false);
  protected readonly step = signal<Step>('qr');
  protected readonly settings = signal<MfaSettings | null>(null);
  protected readonly codes = signal<string[]>([]);
  protected readonly saved = signal(false);
  protected readonly processing = signal(false);
  protected readonly attempted = signal(false);
  protected readonly windowError = signal<string | null>(null);
  protected readonly passwordView = signal(false);
  /** Ventana para confirmar el correo o verificar el celular con un código. */
  protected readonly verifying = signal<'email' | 'phone' | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: ['', Validators.required],
    currentPassword: [''],
  });

  /** Cuántas protecciones recomendadas tiene (correo, dos pasos, códigos suficientes). */
  protected readonly level = computed(() => {
    const e = this.status();
    if (!e) {
      return { points: 0, text: '', class: '' };
    }
    const points =
      Number(e.emailConfirmed) +
      Number(e.mfaEnabled) +
      Number(e.mfaEnabled && e.availableRecoveryCodes > FEW_CODES);
    return points === 3
      ? { points, text: tx('my-profile.highProtection'), class: 'is-ok' }
      : points >= 1 && e.mfaEnabled
        ? { points, text: tx('my-profile.goodProtection'), class: 'is-info' }
        : { points, text: tx('my-profile.basicProtection'), class: 'is-warn' };
  });
  protected readonly fewCodes = computed(() => {
    const e = this.status();
    return !!e && e.mfaEnabled && e.availableRecoveryCodes <= FEW_CODES;
  });

  protected readonly windowTitle = computed(() => {
    switch (this.step()) {
      case 'qr':
        return tx('my-profile.turnTwoStepVerification');
      case 'regenerate':
        return tx('my-profile.generateNewRecoveryCodes');
      case 'deactivate':
        return tx('my-profile.turnOffTwoStepVerification');
      default:
        return tx('my-profile.saveRecoveryCodes');
    }
  });

  /** Carga el estado de seguridad al crear el componente. */
  constructor() {
    this.load();
  }

  /** Consulta y refresca el estado de las protecciones de la cuenta. */
  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.status().subscribe({
      next: (status) => {
        this.status.set(status);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error, tx('my-profile.weCouldNotCheckAccount')));
        this.loading.set(false);
      },
    });
  }

  /** Pide confirmación y reenvía el enlace de validación del correo actual. */
  protected async resendConfirmation(): Promise<void> {
    const email = this.auth.user()?.email;
    if (!email || this.resending()) {
      return;
    }
    const confirmed = await this.confirm.ask({
      title: tx('my-profile.sendConfirmationLink'),
      message: tx('my-profile.weWillSendLinkPrevious', { email: email }),
      accept: tx('my-profile.yesSendLink'),
    });
    if (!confirmed) {
      return;
    }
    this.resending.set(true);
    this.authApi.resendConfirmation(email).subscribe({
      next: () => {
        this.resending.set(false);
        this.toast.show(tx('my-profile.weSentLinkCheckInbox', { email: email }), 'ok');
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  /** Paso 1 de activar: la API genera la clave y el QR (aún sin activar nada). */
  protected startActivation(): void {
    if (this.processing()) {
      return;
    }
    this.processing.set(true);
    this.api.startMfa().subscribe({
      next: (settings) => {
        this.processing.set(false);
        this.settings.set(settings);
        this.open('qr');
      },
      error: (error: unknown) => {
        this.processing.set(false);
        this.toast.show(errorMessage(error), 'err');
        this.load();
      },
    });
  }

  /** Abre la ventana para reemplazar los códigos de recuperación. */
  protected openRegenerate(): void {
    this.open('regenerate');
  }

  /** Abre la ventana para desactivar la verificación en dos pasos. */
  protected openDeactivate(): void {
    this.open('deactivate');
  }

  /** Devuelve el mensaje de validación del código o de la contraseña de la ventana. */
  protected fieldError(field: 'code' | 'currentPassword'): string | null {
    if (!this.attempted()) {
      return null;
    }
    const value = this.form.controls[field].value;
    if (field === 'currentPassword') {
      return value === '' ? tx('common.enterPassword') : null;
    }
    if (value.trim() === '') {
      return this.step() === 'deactivate'
        ? tx('common.enterCodeFromAppRecovery')
        : tx('my-profile.enter6DigitCodeFrom');
    }
    const pattern = this.step() === 'deactivate' ? RECOVERY_O_APP_CODE : APP_CODE;
    return pattern.test(value) ? null : tx('common.checkCodeAppCodeHas');
  }

  /** Botón principal de la ventana: activar, generar códigos o desactivar (cada uno se confirma). */
  protected async proceed(event: Event): Promise<void> {
    event.preventDefault();
    this.attempted.set(true);
    this.windowError.set(null);
    const step = this.step();
    if (
      this.processing() ||
      this.fieldError('code') ||
      (step === 'deactivate' && this.fieldError('currentPassword'))
    ) {
      return;
    }
    const code = this.form.controls.code.value.replace(/\s+/g, '').toUpperCase();
    if (step === 'qr') {
      await this.run(
        {
          title: tx('my-profile.turnTwoStepVerification2'),
          message:
            tx('my-profile.fromNowWhenSignWe'),
          accept: tx('common.yesActivate'),
        },
        this.api.confirmMfa(code),
        tx('my-profile.turnedTwoStepVerification'),
      );
    } else if (step === 'regenerate') {
      await this.run(
        {
          title: tx('my-profile.generateNewCodes'),
          message: tx('my-profile.recoveryCodesHadWillStop'),
          accept: tx('my-profile.yesGenerateCodes'),
        },
        this.api.regenerateCodes(code),
        tx('my-profile.generatedNewRecoveryCodes'),
      );
    } else if (step === 'deactivate') {
      const confirmed = await this.confirm.ask({
        title: tx('my-profile.turnOffTwoStepVerification2'),
        message:
          tx('my-profile.accountWillProtectedOnlyPassword'),
        accept: tx('common.yesDeactivate'),
        danger: true,
      });
      if (!confirmed) {
        return;
      }
      this.processing.set(true);
      this.api.deactivateMfa(this.form.controls.currentPassword.value, code).subscribe({
        next: () => {
          this.processing.set(false);
          this.onChangeWindow(false);
          this.toast.show(tx('my-profile.turnedOffTwoStepVerification'), 'info');
        },
        error: (error: unknown) => this.onFail(error),
      });
    }
  }

  /** Copia un valor sensible al portapapeles e informa el resultado. */
  protected async copy(text: string, notice: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show(notice, 'ok');
    } catch {
      this.toast.show(tx('my-profile.weCouldNotCopySelect'), 'err');
    }
  }

  /** Copia todos los códigos de recuperación que se muestran una sola vez. */
  protected copyCodes(): Promise<void> {
    return this.copy(this.codes().join('\n'), tx('my-profile.weCopiedRecoveryCodes'));
  }

  /** Descarga los códigos de recuperación en un archivo de texto local. */
  protected downloadCodes(): void {
    const email = this.auth.user()?.email ?? '';
    const content = [
      tx('my-profile.recoveryCodes2', { appName: this.appName }),
      email,
      '',
      tx('my-profile.eachCodeWorksOnlyOnce'),
      tx('my-profile.keepThemSafePlaceDo'),
      '',
      ...this.codes(),
      '',
    ].join('\r\n');
    downloadText(tx('my-profile.recoveryCodesTxt', { appName: this.appName }), content);
  }

  /** Cierra la ventana de códigos solo si la persona confirmó que los guardó. */
  protected finish(): void {
    if (!this.saved()) {
      this.windowError.set(tx('my-profile.checkBoxWhenHaveSaved'));
      return;
    }
    this.onChangeWindow(false);
  }

  /** Al cerrar la ventana (también con Escape o la X) se olvidan la clave y los códigos mostrados. */
  protected onChangeWindow(isOpen: boolean): void {
    const wasOpen = this.window();
    this.window.set(isOpen);
    if (!isOpen && wasOpen) {
      this.settings.set(null);
      this.codes.set([]);
      this.form.reset();
      this.load();
    }
  }

  /** Prepara y abre la ventana MFA en el paso solicitado. */
  private open(step: Step): void {
    this.step.set(step);
    this.form.reset();
    this.attempted.set(false);
    this.windowError.set(null);
    this.saved.set(false);
    this.window.set(true);
    queueMicrotask(() =>
      document.getElementById(step === 'deactivate' ? 'mfa-password' : 'mfa-code')?.focus(),
    );
  }

  /** Confirma una acción sensible de MFA y muestra los códigos resultantes. */
  private async run(
    question: { title: string; message: string; accept: string },
    action: Observable<RecoveryCodes>,
    notice: string,
  ): Promise<void> {
    if (!(await this.confirm.ask(question))) {
      return;
    }
    this.processing.set(true);
    action.subscribe({
      next: ({ codes }) => {
        this.processing.set(false);
        this.settings.set(null);
        this.codes.set(codes);
        this.saved.set(false);
        this.windowError.set(null);
        this.step.set('codes');
        this.toast.show(notice, 'ok');
      },
      error: (error: unknown) => this.onFail(error),
    });
  }

  /** Muestra un error de MFA y permite volver a escribir el código. */
  private onFail(error: unknown): void {
    this.processing.set(false);
    const errors = errorsByField(error);
    this.windowError.set(errors['code'] ?? errors['currentPassword'] ?? errorMessage(error));
    this.form.controls.code.reset();
    this.attempted.set(false);
  }
}
