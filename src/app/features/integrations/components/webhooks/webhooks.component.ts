import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  WebhookDeliveryItem,
  WebhookEvent,
  DELIVERY_VIEW,
  Webhook,
} from '../../../../core/models/webhook.model';
import { WebhooksApi } from '../../../../core/services/api/webhooks.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError } from '../../../../core/utils/forms';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Webhooks: la API avisa a la dirección HTTPS del cliente cuando cambia el estado de un comprobante o una guía en
 * SUNAT, con una firma HMAC hecha con el secreto. El secreto se muestra una sola vez (al crear o regenerar). Cada
 * webhook tiene su historial de entregas.
 */
@Component({
  selector: 'app-webhooks',
  imports: [DatePipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './webhooks.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WebhooksComponent {
  private readonly api = inject(WebhooksApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly deliveryView = DELIVERY_VIEW;
  protected readonly webhooks = signal<Webhook[]>([]);
  protected readonly events = signal<WebhookEvent[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly isOpen = signal(false);
  protected readonly editing = signal<Webhook | null>(null);
  protected readonly sent = signal(false);
  protected readonly saving = signal(false);
  protected readonly secret = signal<{ url: string; secret: string } | null>(null);

  protected readonly ofHistory = signal<Webhook | null>(null);
  protected readonly deliveries = signal<WebhookDeliveryItem[] | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    url: ['', [Validators.required, Validators.pattern(/^https:\/\/\S+$/i)]],
    events: this.fb.nonNullable.control<string[]>([], Validators.required),
    active: [true],
  });

  constructor() {
    this.api.events().subscribe({ next: (e) => this.events.set(e) });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: (list) => {
        this.webhooks.set(list);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'No pudimos cargar los webhooks.'));
        this.loading.set(false);
      },
    });
  }

  protected description(code: string): string {
    return this.events().find((e) => e.code === code)?.description ?? code;
  }

  protected newItem(): void {
    this.editing.set(null);
    this.form.reset({ url: '', events: this.events().map((e) => e.code), active: true });
    this.sent.set(false);
    this.isOpen.set(true);
  }

  protected edit(webhook: Webhook): void {
    this.editing.set(webhook);
    this.form.reset({ url: webhook.url, events: [...webhook.events], active: webhook.active });
    this.sent.set(false);
    this.isOpen.set(true);
  }

  protected markEvent(code: string, checked: boolean): void {
    const current = this.form.controls.events.value;
    this.form.controls.events.setValue(
      checked ? [...new Set([...current, code])] : current.filter((e) => e !== code),
    );
    this.form.controls.events.markAsTouched();
  }

  protected fieldError(field: 'url' | 'events'): string | null {
    return fieldError(this.form.controls[field], this.sent(), {
      required: field === 'url' ? 'Escribe la dirección.' : 'Elige al menos un evento.',
      pattern: 'Debe empezar con https:// (solo direcciones seguras).',
    });
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    if (this.form.invalid || this.saving()) {
      return;
    }
    const existing = this.editing();
    const data = this.form.getRawValue();
    if (
      !(await this.confirm.ask({
        title: existing ? '¿Guardar los cambios del webhook?' : '¿Registrar el webhook?',
        message: `Avisaremos a ${data.url} cuando ocurra: ${data.events.map((e) => this.description(e).toLowerCase()).join('; ')}.`,
        accept: existing ? 'Sí, guardar' : 'Sí, registrar',
      }))
    ) {
      return;
    }
    this.saving.set(true);
    const request = existing
      ? this.api.update(existing.publicId, data)
      : this.api.create(data);
    request.subscribe({
      next: (webhook) => {
        this.saving.set(false);
        this.isOpen.set(false);
        if (webhook.secret) {
          this.secret.set({ url: webhook.url, secret: webhook.secret });
        } else {
          this.toast.show('Webhook actualizado.', 'ok');
        }
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!applyErrorsApi(this.form, error)) {
          this.toast.show(errorMessage(error), 'err');
        }
      },
    });
  }

  protected async regenerate(webhook: Webhook): Promise<void> {
    if (
      !(await this.confirm.ask({
        title: '¿Generar un secreto nuevo?',
        message: `El secreto actual de ${webhook.url} dejará de servir: tu sistema tendrá que usar el nuevo para verificar las firmas.`,
        accept: 'Sí, generar',
        danger: true,
      }))
    ) {
      return;
    }
    this.api.regenerateSecret(webhook.publicId).subscribe({
      next: (current) => {
        if (current.secret) {
          this.secret.set({ url: current.url, secret: current.secret });
        }
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }

  protected async remove(webhook: Webhook): Promise<void> {
    if (
      !(await this.confirm.ask({
        title: '¿Eliminar el webhook?',
        message: `Dejaremos de avisar a ${webhook.url}. Esta acción no se puede deshacer.`,
        accept: 'Sí, eliminar',
        danger: true,
      }))
    ) {
      return;
    }
    this.api.remove(webhook.publicId).subscribe({
      next: () => {
        this.toast.show('Webhook eliminado.', 'ok');
        this.load();
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }

  protected historyView(webhook: Webhook): void {
    this.ofHistory.set(webhook);
    this.deliveries.set(null);
    this.api.deliveries(webhook.publicId).subscribe({
      next: (deliveries) => this.deliveries.set(deliveries),
      error: (error: unknown) => {
        this.ofHistory.set(null);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  protected async copySecret(): Promise<void> {
    const current = this.secret();
    if (!current) {
      return;
    }
    try {
      await navigator.clipboard.writeText(current.secret);
      this.toast.show('Secreto copiado.', 'ok');
    } catch {
      this.toast.show('No pudimos copiarlo: selecciónalo y cópialo a mano.', 'err');
    }
  }
}
