import { DatePipe, DecimalPipe } from '@angular/common';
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
import { DOCUMENT_TYPE_NAME } from '../../../../core/models/document.model';
import {
  DESPATCH_ADVICE_TYPE_CODE,
  DespatchAdviceDetail,
  DespatchAdvicePart,
  despatchAdviceNumber,
  canSendDespatchAdvice,
  WEIGHT_UNITS,
  despatchAdviceStatusView,
} from '../../../../core/models/despatch-advice.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { CatalogsApi } from '../../../../core/services/api/catalogs.api';
import { DespatchAdvicesApi } from '../../../../core/services/api/despatch-advices.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { saveFile } from '../../../../core/utils/files';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/**
 * Detalle de una guía de remisión (al emitirla y en la lista): semáforo de SUNAT, traslado, partes, recorrido,
 * transporte, documentos relacionados y bienes, con enviar o consultar a SUNAT y las descargas (PDF A4 o ticket, XML y CDR). El PDF lo
 * genera la API; aquí solo se descarga.
 */
@Component({
  selector: 'app-despatch-advice-detail',
  imports: [TxPipe, DatePipe, DecimalPipe, IconComponent],
  templateUrl: './despatch-advice-detail.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DespatchAdviceDetailComponent {
  private readonly api = inject(DespatchAdvicesApi);
  private readonly catalogs = inject(CatalogsApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly despatchAdvice = input.required<DespatchAdviceDetail>();
  /** La guía cambió (se envió o se consultó a SUNAT). */
  readonly updated = output<DespatchAdviceDetail>();

  protected readonly shortType = SHORT_DOCUMENT_TYPE;
  protected readonly number = computed(() => despatchAdviceNumber(this.despatchAdvice()));
  protected readonly typeName = computed(
    () => DOCUMENT_TYPE_NAME[DESPATCH_ADVICE_TYPE_CODE[this.despatchAdvice().type]],
  );
  protected readonly currentView = computed(() => despatchAdviceStatusView(this.despatchAdvice().status));
  protected readonly canSend = computed(
    () => canSendDespatchAdvice(this.despatchAdvice().status) && this.auth.hasPermission(PERMISSIONS.issueDespatchAdvices),
  );
  /** Ya tiene ticket: el botón consulta la respuesta en lugar de volver a enviar. */
  protected readonly waitingSunat = computed(() =>
    ['Sent', 'SubmissionPending'].includes(this.despatchAdvice().status),
  );
  protected readonly weightUnit = computed(
    () => WEIGHT_UNITS.find((u) => u.code === this.despatchAdvice().weightUnit)?.name ?? '',
  );

  protected readonly sending = signal(false);
  protected readonly downloadingPdf = signal(false);
  private readonly reasons = signal<Record<string, string>>({});
  private readonly modes = signal<Record<string, string>>({});
  private readonly relatedTypes = signal<Record<string, string>>({});

  /** Partes de la guía que se muestran (las que vienen con datos), con su título. */
  protected readonly parts = computed(() => {
    const g = this.despatchAdvice();
    return [
      { title: 'Sender', part: g.sender },
      { title: tx('sales.recipient'), part: g.recipient },
      { title: 'Proveedor', part: g.provider },
      { title: 'Comprador', part: g.buyer },
      { title: tx('sales.paysFreight'), part: g.payer },
    ].filter((p): p is { title: string; part: DespatchAdvicePart } => !!p.part);
  });

  constructor() {
    this.catalogs.get('20').subscribe({
      next: (c) =>
        this.reasons.set(Object.fromEntries(c.items.map((i) => [i.code, i.description]))),
    });
    this.catalogs.get('61').subscribe({
      next: (c) =>
        this.relatedTypes.set(
          Object.fromEntries(c.items.map((i) => [i.code, i.description])),
        ),
    });
    this.catalogs.get('18').subscribe({
      next: (c) =>
        this.modes.set(Object.fromEntries(c.items.map((i) => [i.code, i.description]))),
    });
  }

  protected reason(code: string | null): string {
    return code ? (this.reasons()[code] ?? code) : '';
  }

  protected mode(code: string | null): string {
    return code ? (this.modes()[code] ?? code) : '';
  }

  protected relatedType(code: string): string {
    return this.relatedTypes()[code] ?? code;
  }

  protected async send(): Promise<void> {
    if (this.sending()) {
      return;
    }
    const g = this.despatchAdvice();
    const query = this.waitingSunat();
    if (
      !(await this.confirm.ask(
        query
          ? {
              title: tx('sales.checkSunatResponse'),
              message: tx('sales.weWillCheckWhetherSunat', { number: this.number() }),
              accept: tx('sales.yesCheck'),
            }
          : {
              title: tx('sales.sendDespatchAdviceSunat'),
              message: tx('sales.willSignedSent', { typeName: this.typeName().toLowerCase(), number: this.number() }),
              accept: tx('common.yesSend'),
            },
      ))
    ) {
      return;
    }
    this.sending.set(true);
    this.api.send(g.publicId).subscribe({
      next: (current) => {
        this.sending.set(false);
        const currentView = despatchAdviceStatusView(current.status);
        this.toast.show(
          tx('sales.despatchAdvice3', { current: despatchAdviceNumber(current), text: currentView.text.toLowerCase() }),
          currentView.class === 'is-ok' ? 'ok' : currentView.class === 'is-err' ? 'err' : 'info',
        );
        this.updated.emit(current);
      },
      error: (error: unknown) => {
        this.sending.set(false);
        this.toast.show(errorMessage(error, tx('sales.weCouldNotSendDespatch')), 'err');
      },
    });
  }

  protected downloadPdf(format: 'A4' | 'Ticket'): void {
    if (this.downloadingPdf()) {
      return;
    }
    this.downloadingPdf.set(true);
    this.api.downloadPdf(this.despatchAdvice().publicId, format).subscribe({
      next: (response) => {
        this.downloadingPdf.set(false);
        saveFile(response, `${this.number()}-${format}.pdf`);
      },
      error: (error: unknown) => {
        this.downloadingPdf.set(false);
        this.toast.show(errorMessage(error, tx('sales.weCouldNotGeneratePdf')), 'err');
      },
    });
  }

  protected download(file: 'xml' | 'cdr'): void {
    this.api.download(this.despatchAdvice().publicId, file).subscribe({
      next: (response) =>
        saveFile(
          response,
          file === 'xml' ? `${this.number()}.xml` : `R-${this.number()}.zip`,
        ),
      error: (error: unknown) =>
        this.toast.show(errorMessage(error, tx('sales.weCouldNotDownloadFile')), 'err'),
    });
  }
}
