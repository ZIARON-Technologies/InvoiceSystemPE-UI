import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { SHORT_DOCUMENT_TYPE } from '../../../../core/models/customer.model';
import {
  IGV_AFFECTATIONS,
  DocumentDetail,
  DocumentShareLinkDetail,
  DOCUMENT_TYPE_NAME,
  PERCEPTION_REGIMES,
  INVOICE_OPERATION_TYPES,
  isExport,
  resultMessage,
  statusView,
} from '../../../../core/models/document.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { DocumentsApi } from '../../../../core/services/api/documents.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { saveAsFile, timeBrand } from '../../../../core/utils/files';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Detalle de un comprobante con su estado en SUNAT: mensaje claro, observaciones, ítems, totales y las
 * acciones de descargar (XML y constancia) y reenviar. Lo usan la pantalla de emitir (resultado) y la lista.
 */
@Component({
  selector: 'app-document-detail',
  imports: [RouterLink, IconComponent, ModalComponent, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './document-detail.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentDetailComponent {
  private readonly api = inject(DocumentsApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  /** Comprobante a mostrar. */
  readonly document = input.required<DocumentDetail>();
  /** Se emite con el comprobante actualizado después de reenviarlo. */
  readonly updated = output<DocumentDetail>();

  protected readonly shortType = SHORT_DOCUMENT_TYPE;
  protected readonly resending = signal(false);
  protected readonly downloadingPdf = signal(false);
  protected readonly voiding = signal(false);
  protected readonly modalVoidOpen = signal(false);
  protected readonly voidingReason = signal('');
  protected readonly openEmailModal = signal(false);
  protected readonly destinationEmail = signal('');
  protected readonly emailSending = signal(false);
  protected readonly emailError = signal<string | null>(null);
  protected readonly creatingLink = signal(false);
  protected readonly sharedLink = signal<DocumentShareLinkDetail | null>(null);
  protected readonly openLinkModal = signal(false);
  protected readonly typeName = computed(
    () => DOCUMENT_TYPE_NAME[this.document().documentType] ?? 'Comprobante',
  );
  protected readonly status = computed(() =>
    statusView(this.document().status, this.document().nextAttemptAt),
  );
  /** Color del aviso de SUNAT: el mismo del semáforo. */
  protected readonly noticeClass = computed(() => this.status().class);
  protected readonly canResend = computed(
    () =>
      ['SubmissionError', 'SubmissionPending'].includes(this.document().status) &&
      this.canIssueTypeThis(),
  );
  /** Anulación pedida y sin respuesta final de SUNAT: no se ofrece anular otra vez ni emitir notas. */
  protected readonly voidingInProcess = computed(
    () => this.document().state?.voiding === 'InProcess',
  );
  /**
   * La API decide qué se puede hacer: baja dentro de los 7 días y sin notas vigentes; notas solo sobre una factura o
   * boleta aceptada que no esté anulada con una nota de crédito total, y la de crédito hasta su saldo.
   */
  protected readonly actions = computed(() => this.document().actions ?? null);
  protected readonly canVoid = computed(
    () => !!this.actions()?.canVoid && this.auth.hasPermission(PERMISSIONS.documentsVoid),
  );
  protected readonly canIssueCreditNote = computed(
    () => !!this.actions()?.canIssueCreditNote && this.auth.hasPermission(PERMISSIONS.notesIssue),
  );
  protected readonly canIssueDebitNote = computed(
    () => !!this.actions()?.canIssueDebitNote && this.auth.hasPermission(PERMISSIONS.notesIssue),
  );
  /** Avisos de por qué no se ofrece la baja o las notas (sin repetir el mismo texto). */
  protected readonly actionNotices = computed(() => {
    const actions = this.actions();
    const notices = [actions?.noteNotReason, actions?.notReasonVoid].filter(
      (text): text is string => !!text,
    );
    return [...new Set(notices)];
  });
  /** Saldo para notas de crédito, solo si ya tiene alguna (si no, el saldo es el total y no hace falta decirlo). */
  protected readonly partialBalance = computed(() => {
    const actions = this.actions();
    return actions?.canIssueCreditNote && actions.creditNoteBalance < this.document().total
      ? actions.creditNoteBalance
      : null;
  });
  /** Último día para la baja (dd/MM/yyyy), sin pasar por zonas horarias: llega como yyyy-MM-dd. */
  protected readonly voidingDeadline = computed(() => {
    const until = this.canVoid() ? this.actions()?.voidUntil : null;
    if (!until) {
      return null;
    }
    const [year, month, day] = until.split('-');
    return `${day}/${month}/${year}`;
  });
  /** Solo lo aceptado por SUNAT se envía al cliente. */
  protected readonly canSendEmail = computed(
    () =>
      ['Accepted', 'AcceptedWithObservations'].includes(this.document().status) &&
      this.canIssueTypeThis(),
  );
  /** Reenviar o enviar por correo pide el permiso de emitir ese tipo: facturas y boletas, o notas. */
  private canIssueTypeThis(): boolean {
    return this.auth.hasPermission(
      ['07', '08'].includes(this.document().documentType)
        ? PERMISSIONS.notesIssue
        : PERMISSIONS.documentsIssue,
    );
  }
  protected readonly symbol = computed(() =>
    this.document().currency === 'USD' ? 'US$ ' : 'S/ ',
  );

  /** Leyendas de las operaciones de la factura (anticipo, exportación, detracción, percepción y retención). */
  protected readonly operations = computed(() => {
    const c = this.document();
    const dinero = (amount: number, symbol: string) =>
      `${symbol}${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const lines: string[] = [];
    if (c.isPrepayment) {
      lines.push('Factura por un anticipo recibido.');
    }
    for (const a of c.prepayments ?? []) {
      lines.push(`Anticipo descontado: ${a.seriesNumber} por ${dinero(a.total, this.symbol())}.`);
    }
    if (isExport(c.operationType)) {
      const type = INVOICE_OPERATION_TYPES.find((o) => o.code === c.operationType)?.name;
      lines.push(`${type ?? 'Exportación'}: sin IGV.`);
    }
    if (c.exchangeRate && c.currency !== 'PEN') {
      lines.push(`Tipo de cambio: S/ ${c.exchangeRate.toFixed(3)}.`);
    }
    if (c.detraction) {
      const d = c.detraction;
      lines.push(
        `Detracción ${d.percentage} % (bien o servicio ${d.code}): ${dinero(d.amount, 'S/ ')} a la cuenta ${d.account} del Banco de la Nación.`,
      );
    }
    if (c.perception) {
      const p = c.perception;
      const regime = PERCEPTION_REGIMES.find((r) => r.code === p.code)?.name ?? p.code;
      lines.push(
        `Percepción (${regime}): ${dinero(p.amount, 'S/ ')}. Total a cobrar con percepción: ${dinero(p.total, 'S/ ')}.`,
      );
    }
    if (c.withholding) {
      lines.push(
        `Retención del IGV ${c.withholding.percentage} %: ${dinero(c.withholding.amount, this.symbol())}.`,
      );
    }
    return lines;
  });

  protected affectation(code: string): string {
    return IGV_AFFECTATIONS.find((a) => a.code === code)?.name ?? code;
  }

  /**
   * Nombre único por descarga: tipo, número, formato y la fecha y hora en que se descarga
   * ("Factura_F001-00000002_A4_2026-12-26_15-31-45.pdf").
   */
  private downloadName(format: string, extension: string): string {
    const type =
      (
        {
          '01': 'Factura',
          '03': 'Boleta',
          '07': 'Nota-de-credito',
          '08': 'Nota-de-debito',
        } as Record<string, string>
      )[this.document().documentType] ?? 'Comprobante';
    return `${type}_${this.document().seriesNumber}_${format}_${timeBrand()}.${extension}`;
  }

  protected download(file: 'xml' | 'cdr'): void {
    const c = this.document();
    this.api.download(c.publicId, file).subscribe({
      next: (response) =>
        saveAsFile(
          response,
          file === 'xml'
            ? this.downloadName('XML', 'xml')
            : this.downloadName('Constancia-SUNAT', 'zip'),
        ),
      error: (error: unknown) =>
        this.toast.show(errorMessage(error, 'No pudimos descargar el archivo.'), 'err'),
    });
  }

  protected downloadPdf(format: 'A4' | 'Ticket'): void {
    if (this.downloadingPdf()) {
      return;
    }
    // Descargar no cambia nada: no se confirma, para imprimir rápido tras la venta.
    const c = this.document();
    this.downloadingPdf.set(true);
    this.api.downloadPdf(c.publicId, format).subscribe({
      next: (response) => {
        this.downloadingPdf.set(false);
        saveAsFile(
          response,
          this.downloadName(format === 'A4' ? 'A4' : 'Ticket-80mm', 'pdf'),
        );
      },
      error: (error: unknown) => {
        this.downloadingPdf.set(false);
        this.toast.show(errorMessage(error, 'No pudimos generar el PDF.'), 'err');
      },
    });
  }

  protected resend(): void {
    if (this.resending()) {
      return;
    }
    this.resending.set(true);
    this.api.resend(this.document().publicId).subscribe({
      next: (current) => {
        this.resending.set(false);
        const message = resultMessage(current);
        this.toast.show(message.text, message.notice);
        this.updated.emit(current);
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  protected openVoiding(): void {
    this.voidingReason.set('');
    this.modalVoidOpen.set(true);
  }

  protected updateReason(event: Event): void {
    this.voidingReason.set((event.target as HTMLTextAreaElement).value);
  }

  protected async requestVoiding(): Promise<void> {
    const reason = this.voidingReason().trim();
    if (!reason || reason.length > 100) {
      this.toast.show('Escribe un motivo de hasta 100 caracteres.', 'err');
      return;
    }
    const c = this.document();
    if (
      !(await this.confirm.ask({
        title: 'Confirmar anulación',
        message: `Solicitarás la anulación de ${this.typeName().toLowerCase()} ${c.seriesNumber}. ${
          c.seriesNumber.toUpperCase().startsWith('B')
            ? 'Se enviará a SUNAT en un resumen diario.'
            : 'Se enviará a SUNAT en una comunicación de baja.'
        }`,
        accept: 'Sí, solicitar anulación',
        danger: true,
      }))
    ) {
      return;
    }
    this.voiding.set(true);
    this.api.voidDocument(c.publicId, { reason }).subscribe({
      next: () => {
        this.voiding.set(false);
        this.modalVoidOpen.set(false);
        this.toast.show(
          'La solicitud de anulación quedó registrada y será enviada a SUNAT.',
          'info',
        );
        // Se vuelve a leer para mostrar "Anulación en proceso" y quitar las acciones que ya no aplican.
        this.api.get(c.publicId).subscribe({
          next: (current) => this.updated.emit(current),
          error: () => undefined,
        });
      },
      error: (error: unknown) => {
        this.voiding.set(false);
        this.toast.show(errorMessage(error, 'No pudimos solicitar la anulación.'), 'err');
      },
    });
  }

  protected openEmail(): void {
    this.destinationEmail.set('');
    this.emailError.set(null);
    this.openEmailModal.set(true);
    queueMicrotask(() => document.getElementById('destination-email')?.focus());
  }

  protected updateEmail(event: Event): void {
    this.destinationEmail.set((event.target as HTMLInputElement).value);
    this.emailError.set(null);
  }

  /** Envía el PDF y el XML al cliente (al correo escrito o, vacío, al registrado del cliente). Se confirma antes. */
  protected async sendEmail(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.emailSending()) {
      return;
    }
    const email = this.destinationEmail().trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.emailError.set('Ese correo no parece válido. Ejemplo: cliente@empresa.pe');
      return;
    }
    const c = this.document();
    if (
      !(await this.confirm.ask({
        title: `¿Enviar ${this.typeName().toLowerCase()} por correo?`,
        message: `${c.seriesNumber} llegará con el PDF y el XML a ${email || 'el correo registrado del cliente'}.`,
        accept: 'Sí, enviar',
      }))
    ) {
      return;
    }
    this.emailSending.set(true);
    this.api.sendByEmail(c.publicId, email || null).subscribe({
      next: (destination) => {
        this.emailSending.set(false);
        this.openEmailModal.set(false);
        this.toast.show(`Enviamos ${c.seriesNumber} a ${destination}.`, 'ok');
      },
      error: (error: unknown) => {
        this.emailSending.set(false);
        const errors = errorsByField(error);
        this.emailError.set(
          errors['email'] ?? errorMessage(error, 'No pudimos enviar el correo.'),
        );
      },
    });
  }

  /** Crea un enlace temporal del comprobante aceptado tras confirmarlo con la persona usuaria. */
  protected async createSharedLink(): Promise<void> {
    if (this.creatingLink()) {
      return;
    }
    const c = this.document();
    if (
      !(await this.confirm.ask({
        title: '¿Crear enlace para compartir?',
        message: `Cualquier persona con el enlace podrá descargar el PDF de ${this.typeName().toLowerCase()} ${c.seriesNumber} hasta su vencimiento.`,
        accept: 'Sí, crear enlace',
      }))
    ) {
      return;
    }
    this.creatingLink.set(true);
    this.api.createSharedLink(c.publicId).subscribe({
      next: (link) => {
        this.creatingLink.set(false);
        this.sharedLink.set(link);
        this.openLinkModal.set(true);
      },
      error: (error: unknown) => {
        this.creatingLink.set(false);
        this.toast.show(
          errorMessage(error, 'No pudimos crear el enlace para compartir.'),
          'err',
        );
      },
    });
  }

  /** Copia el enlace temporal para compartirlo por el canal que prefiera la persona usuaria. */
  protected copyLink(): void {
    const link = this.sharedLink();
    if (!link) {
      return;
    }
    navigator.clipboard?.writeText(link.documentUrl).then(
      () => this.toast.show('Enlace copiado.', 'ok'),
      () => this.toast.show('No pudimos copiarlo. Selecciónalo y cópialo manualmente.', 'info'),
    );
  }

  /** Revoca el enlace mostrado y elimina el acceso público al PDF. */
  protected async revokeLink(): Promise<void> {
    const link = this.sharedLink();
    if (!link) {
      return;
    }
    if (
      !(await this.confirm.ask({
        title: '¿Revocar enlace compartido?',
        message: 'El enlace dejará de funcionar de inmediato y no podrá recuperarse.',
        accept: 'Sí, revocar enlace',
        danger: true,
      }))
    ) {
      return;
    }
    this.api.revokeSharedLink(this.document().publicId, link.id).subscribe({
      next: () => {
        this.openLinkModal.set(false);
        this.sharedLink.set(null);
        this.toast.show('El enlace compartido fue revocado.', 'ok');
      },
      error: (error: unknown) =>
        this.toast.show(errorMessage(error, 'No pudimos revocar el enlace.'), 'err'),
    });
  }
}
