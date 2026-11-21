import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  EntregaWebhook,
  EventoWebhook,
  VISTA_ENTREGA,
  Webhook,
} from '../../../../core/models/webhook.model';
import { WebhooksApi } from '../../../../core/services/api/webhooks.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo } from '../../../../core/utils/formularios';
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

  protected readonly vistaEntrega = VISTA_ENTREGA;
  protected readonly webhooks = signal<Webhook[]>([]);
  protected readonly eventos = signal<EventoWebhook[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly abierto = signal(false);
  protected readonly editando = signal<Webhook | null>(null);
  protected readonly enviado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly secreto = signal<{ url: string; secreto: string } | null>(null);

  protected readonly historialDe = signal<Webhook | null>(null);
  protected readonly entregas = signal<EntregaWebhook[] | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    url: ['', [Validators.required, Validators.pattern(/^https:\/\/\S+$/i)]],
    eventos: this.fb.nonNullable.control<string[]>([], Validators.required),
    activo: [true],
  });

  constructor() {
    this.api.eventos().subscribe({ next: (e) => this.eventos.set(e) });
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.api.listar().subscribe({
      next: (lista) => {
        this.webhooks.set(lista);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos cargar los webhooks.'));
        this.cargando.set(false);
      },
    });
  }

  protected descripcion(codigo: string): string {
    return this.eventos().find((e) => e.codigo === codigo)?.descripcion ?? codigo;
  }

  protected nuevo(): void {
    this.editando.set(null);
    this.form.reset({ url: '', eventos: this.eventos().map((e) => e.codigo), activo: true });
    this.enviado.set(false);
    this.abierto.set(true);
  }

  protected editar(webhook: Webhook): void {
    this.editando.set(webhook);
    this.form.reset({ url: webhook.url, eventos: [...webhook.eventos], activo: webhook.activo });
    this.enviado.set(false);
    this.abierto.set(true);
  }

  protected marcarEvento(codigo: string, marcado: boolean): void {
    const actuales = this.form.controls.eventos.value;
    this.form.controls.eventos.setValue(
      marcado ? [...new Set([...actuales, codigo])] : actuales.filter((e) => e !== codigo),
    );
    this.form.controls.eventos.markAsTouched();
  }

  protected errorCampo(campo: 'url' | 'eventos'): string | null {
    return errorCampo(this.form.controls[campo], this.enviado(), {
      required: campo === 'url' ? 'Escribe la dirección.' : 'Elige al menos un evento.',
      pattern: 'Debe empezar con https:// (solo direcciones seguras).',
    });
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    if (this.form.invalid || this.guardando()) {
      return;
    }
    const existente = this.editando();
    const datos = this.form.getRawValue();
    if (
      !(await this.confirm.preguntar({
        titulo: existente ? '¿Guardar los cambios del webhook?' : '¿Registrar el webhook?',
        mensaje: `Avisaremos a ${datos.url} cuando ocurra: ${datos.eventos.map((e) => this.descripcion(e).toLowerCase()).join('; ')}.`,
        aceptar: existente ? 'Sí, guardar' : 'Sí, registrar',
      }))
    ) {
      return;
    }
    this.guardando.set(true);
    const peticion = existente
      ? this.api.actualizar(existente.idPublico, datos)
      : this.api.crear(datos);
    peticion.subscribe({
      next: (webhook) => {
        this.guardando.set(false);
        this.abierto.set(false);
        if (webhook.secreto) {
          this.secreto.set({ url: webhook.url, secreto: webhook.secreto });
        } else {
          this.toast.mostrar('Webhook actualizado.', 'ok');
        }
        this.cargar();
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        if (!aplicarErroresApi(this.form, error)) {
          this.toast.mostrar(mensajeDeError(error), 'err');
        }
      },
    });
  }

  protected async regenerar(webhook: Webhook): Promise<void> {
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Generar un secreto nuevo?',
        mensaje: `El secreto actual de ${webhook.url} dejará de servir: tu sistema tendrá que usar el nuevo para verificar las firmas.`,
        aceptar: 'Sí, generar',
        peligro: true,
      }))
    ) {
      return;
    }
    this.api.regenerarSecreto(webhook.idPublico).subscribe({
      next: (actual) => {
        if (actual.secreto) {
          this.secreto.set({ url: actual.url, secreto: actual.secreto });
        }
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }

  protected async eliminar(webhook: Webhook): Promise<void> {
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Eliminar el webhook?',
        mensaje: `Dejaremos de avisar a ${webhook.url}. Esta acción no se puede deshacer.`,
        aceptar: 'Sí, eliminar',
        peligro: true,
      }))
    ) {
      return;
    }
    this.api.eliminar(webhook.idPublico).subscribe({
      next: () => {
        this.toast.mostrar('Webhook eliminado.', 'ok');
        this.cargar();
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }

  protected verHistorial(webhook: Webhook): void {
    this.historialDe.set(webhook);
    this.entregas.set(null);
    this.api.entregas(webhook.idPublico).subscribe({
      next: (entregas) => this.entregas.set(entregas),
      error: (error: unknown) => {
        this.historialDe.set(null);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  protected async copiarSecreto(): Promise<void> {
    const actual = this.secreto();
    if (!actual) {
      return;
    }
    try {
      await navigator.clipboard.writeText(actual.secreto);
      this.toast.mostrar('Secreto copiado.', 'ok');
    } catch {
      this.toast.mostrar('No pudimos copiarlo: selecciónalo y cópialo a mano.', 'err');
    }
  }
}
