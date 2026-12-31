import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { CertificateApi, CompanyCredential } from '../../../../core/services/api/certificate.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
import { dateLocale } from '../../../../core/i18n/language';
type CertificateField = 'solUser' | 'solPassword' | 'certificate' | 'certificatePassword';

/** Configuración segura del certificado y las credenciales SOL de la empresa activa. */
@Component({
  selector: 'app-certificate',
  imports: [TxPipe, ReactiveFormsModule, IconComponent],
  templateUrl: './certificate.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CertificateComponent {
  private readonly api = inject(CertificateApi);
  /** Avisa que las credenciales quedaron guardadas (el asistente de inicio pasa al siguiente paso). */
  readonly saved = output<void>();
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly inputFile = viewChild<ElementRef<HTMLInputElement>>('inputFile');

  protected readonly current = signal<CompanyCredential | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);
  protected readonly selectedFile = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    solUser: ['', Validators.required],
    solPassword: ['', Validators.required],
    certificate: ['', Validators.required],
    certificatePassword: ['', Validators.required],
  });

  private base64 = '';

  /** Estado útil para orientar la renovación antes de que el certificado impida emitir. */
  protected expirationStatus(): 'not-configured' | 'valid' | 'expiring' | 'expired' {
    const credential = this.current();
    if (!credential?.configured) {
      return 'not-configured';
    }
    if (!credential.certificateExpiresAt) {
      return 'valid';
    }
    const days = Math.ceil(
      (new Date(credential.certificateExpiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000),
    );
    if (days < 0) {
      return 'expired';
    }
    return days <= 60 ? 'expiring' : 'valid';
  }

  /** Mensaje breve que muestra la fecha conocida del certificado sin revelar información sensible. */
  protected expirationNotice(): string {
    const expires = this.current()?.certificateExpiresAt;
    if (!expires) {
      return '';
    }
    const date = new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'long' }).format(new Date(expires));
    return this.expirationStatus() === 'expired'
      ? tx('companies.certificateExpiredUpdateBeforeIssuing', { date: date })
      : tx('companies.certificateExpiresWeRecommendUpdating', { date: date });
  }

  constructor() {
    this.api.get().subscribe({
      next: (credential) => this.current.set(credential),
      error: (error: unknown) => this.error.set(errorMessage(error)),
    });
  }

  protected file(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (!/\.pfx$/i.test(file.name)) {
      this.base64 = '';
      this.selectedFile.set(null);
      this.form.controls.certificate.setValue('');
      input.value = '';
      this.error.set(tx('companies.selectDigitalCertificatePfxExtension'));
      return;
    }

    this.error.set(null);
    const reader = new FileReader();
    reader.onload = () => {
      this.base64 = (reader.result as string).split(',')[1] ?? '';
      this.selectedFile.set(file.name);
      this.form.controls.certificate.setValue(file.name);
    };
    reader.readAsDataURL(file);
  }

  protected fieldError(field: CertificateField): string | null {
    const control = this.form.controls[field];
    return this.sent() && control.invalid ? tx('common.fieldRequired') : null;
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    this.error.set(null);
    if (this.form.invalid || !this.base64 || this.saving()) {
      return;
    }

    const value = this.form.getRawValue();
    const confirmed = await this.confirm.ask({
      title: tx('companies.saveDigitalCertificate'),
      message:
        tx('companies.credentialsWillStoredEncryptedCannot'),
      accept: tx('companies.yesSaveCertificate'),
    });
    if (!confirmed) {
      return;
    }

    this.saving.set(true);
    this.api
      .save({
        solUser: value.solUser,
        solPassword: value.solPassword,
        base64Certificate: this.base64,
        certificatePassword: value.certificatePassword,
      })
      .subscribe({
        next: (credential) => {
          this.current.set(credential);
          this.base64 = '';
          this.selectedFile.set(null);
          const inputFile = this.inputFile();
          if (inputFile) {
            inputFile.nativeElement.value = '';
          }
          this.form.reset();
          this.sent.set(false);
          this.saving.set(false);
          this.toast.show(tx('companies.certificateSavedSecurely'), 'ok');
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(errorMessage(error));
        },
      });
  }
}
