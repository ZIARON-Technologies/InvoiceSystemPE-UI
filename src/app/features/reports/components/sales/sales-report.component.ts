import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { RouterLink } from '@angular/router';
import { statusView } from '../../../../core/models/document.model';
import { SaleReport } from '../../../../core/models/panel.model';
import { DocumentsApi } from '../../../../core/services/api/documents.api';
import { ReportFilters, PanelApi } from '../../../../core/services/api/panel.api';
import { AlertService } from '../../../../core/services/ui/alert.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { saveFile, saveAsFile, timeBrand } from '../../../../core/utils/files';
import { errorMessage } from '../../../../core/utils/api-errors';
import { shortDate } from '../../../../core/utils/dates';
import { DateRangePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
import { dateLocale } from '../../../../core/i18n/language';
interface Range {
  start: string | null;
  end: string | null;
}

/**
 * Reporte real de ventas y descargas del período: Excel (CSV), archivo SIRE (RVIE) del mes y un ZIP con los XML, CDR y
 * PDF de los comprobantes.
 */
@Component({
  selector: 'app-sales-report',
  imports: [TxPipe, DecimalPipe, ReactiveFormsModule, RouterLink, DateRangePickerComponent, IconComponent],
  templateUrl: './sales-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReportComponent {
  private readonly api = inject(PanelApi);
  private readonly alerts = inject(AlertService);
  private readonly documents = inject(DocumentsApi);
  private readonly confirm = inject(ConfirmService);
  protected readonly downloading = signal<'sire' | 'zip' | null>(null);
  protected readonly report = signal<SaleReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly today = isoDate(new Date());
  protected readonly form = new FormGroup({
    range: new FormControl<Range>(monthRange(), { validators: Validators.required }),
    documentType: new FormControl('', { nonNullable: true }),
    status: new FormControl('', { nonNullable: true }),
  });
  protected readonly types = [
    { code: '01', name: tx('reports.invoices') },
    { code: '03', name: tx('reports.receipts') },
    { code: '07', name: tx('common.creditNotes') },
    { code: '08', name: tx('common.debitNotes') },
  ];
  protected readonly statuses = [
    { code: 'Accepted', name: tx('common.accepted') },
    { code: 'SubmissionPending', name: tx('common.pendingSunat') },
    { code: 'Rejected', name: tx('common.rejected2') },
    { code: 'Voided', name: tx('common.voided') },
  ];
  protected readonly statusView = statusView;
  /** Ruta del listado de cada tipo, para abrir el comprobante desde el reporte. */
  protected readonly paths: Record<string, string> = {
    '01': '/sales/documents/invoices',
    '03': '/sales/documents/receipts',
    '07': '/sales/documents/credit-notes',
    '08': '/sales/documents/debit-notes',
  };

  private filters(): ReportFilters {
    const { documentType, status } = this.form.getRawValue();
    return { documentType, status };
  }

  constructor() {
    this.query();
  }

  protected query(): void {
    const range = this.form.controls.range.value;
    if (!range?.start || !range.end) {
      this.error.set(tx('reports.chooseStartEndDatesReport'));
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.getSales(range.start, range.end, this.filters()).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected exportFile(): void {
    const range = this.form.controls.range.value;
    if (!range?.start || !range.end) {
      return;
    }
    this.exporting.set(true);
    this.api.exportSales(range.start, range.end, this.filters()).subscribe({
      next: (response) => {
        saveAsFile(
          response,
          tx('reports.salesCsv', { start: range.start, end: range.end, timeBrand: timeBrand() }),
        );
        this.exporting.set(false);
        this.alerts.success(undefined, tx('reports.canOpenFileExcel'), tx('reports.reportDownloaded'));
      },
      error: (error) => {
        this.exporting.set(false);
        this.alerts.error(undefined, errorMessage(error), tx('reports.weCouldNotDownloadReport'));
      },
    });
  }

  /** SIRE es mensual: se exporta el mes de la fecha inicial del período elegido. */
  protected async exportSire(): Promise<void> {
    const range = this.form.controls.range.value;
    if (!range?.start || this.downloading()) {
      return;
    }
    const month = ofMonth(range.start, this.today);
    if (
      !(await this.confirm.ask({
        title: tx('reports.exportSire'),
        message: tx('reports.replacementFileSalesRegisterProposal', { name: month.name }),
        accept: tx('reports.yesExport'),
      }))
    ) {
      return;
    }
    this.downloading.set('sire');
    this.api.exportSire(month.from, month.until).subscribe({
      next: (response) => {
        this.downloading.set(null);
        saveFile(response, `sire-rvie-${month.from.slice(0, 7)}.txt`);
      },
      error: (error) => {
        this.downloading.set(null);
        this.alerts.error(undefined, errorMessage(error), tx('reports.weCouldNotExportSire'));
      },
    });
  }

  /** ZIP con los XML, CDR y PDF disponibles del período (hasta 12 meses). */
  protected async downloadDocuments(): Promise<void> {
    const range = this.form.controls.range.value;
    if (!range?.start || !range.end || this.downloading()) {
      return;
    }
    if (
      !(await this.confirm.ask({
        title: tx('reports.downloadDocumentsPeriod'),
        message: tx('reports.zipWillPreparedXmlReceipts', { start: shortDate(range.start), end: shortDate(range.end) }),
        accept: tx('reports.yesDownload'),
      }))
    ) {
      return;
    }
    this.downloading.set('zip');
    this.documents.bulkDownload(range.start, range.end).subscribe({
      next: (response) => {
        this.downloading.set(null);
        saveFile(response, tx('reports.documentsZip', { start: range.start, end: range.end }));
      },
      error: (error) => {
        this.downloading.set(null);
        this.alerts.error(undefined, errorMessage(error), tx('reports.weCouldNotPrepareZip'));
      },
    });
  }
}

/** Primer y último día del mes de `fecha` (`yyyy-MM-dd`); el último no pasa de hoy. */
export function ofMonth(
  date: string,
  today: string,
): { from: string; until: string; name: string } {
  const [year, month] = date.split('-').map(Number);
  const last = isoDate(new Date(Date.UTC(year, month, 0)));
  const name = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(dateLocale(), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { from: `${date.slice(0, 7)}-01`, until: last > today ? today : last, name };
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function monthRange(): Range {
  const today = new Date();
  return { start: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), end: isoDate(today) };
}
