import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ApiKey, ApiKeysApi } from '../../../../core/services/api/api-keys.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** API keys de integradores: el secreto se muestra solo una vez al crearlo. */
@Component({
  selector: 'app-api-keys',
  imports: [TxPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './api-keys.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeysComponent {
  private readonly api = inject(ApiKeysApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly keys = signal<ApiKey[]>([]);
  protected readonly isOpen = signal(false);
  protected readonly createdKey = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    environment: ['Test' as 'Test' | 'Production'],
    expires: [''],
  });
  constructor() {
    this.reload();
  }
  protected reload(): void {
    this.api.list().subscribe({
      next: (k) => {
        this.keys.set(k);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
  protected async create(): Promise<void> {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (
      !(await this.confirm.ask({
        title: tx('integrations.createApiKey'),
        message: tx('integrations.fullKeyWillShownOnly'),
        accept: tx('common.yesCreate'),
      }))
    )
      return;
    this.api.create({ ...v, expires: v.expires || null }).subscribe({
      next: (r) => {
        this.isOpen.set(false);
        this.createdKey.set(r.key);
        this.reload();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
  protected async revoke(key: ApiKey): Promise<void> {
    if (
      !(await this.confirm.ask({
        title: tx('integrations.revokeApiKey'),
        message: tx('integrations.integrationWillStopWorkingImmediately', { name: key.name }),
        accept: tx('integrations.yesRevoke'),
      }))
    )
      return;
    this.api.revoke(key.publicId).subscribe({
      next: () => {
        this.toast.show(tx('integrations.apiKeyRevoked'), 'ok');
        this.reload();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }
  protected environmentLabel(environment: ApiKey['environment']): string {
    return environment === 'Test' ? tx('integrations.integration') : tx('integrations.production');
  }
}
