import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { statusLabels, statusView } from '../../../../core/models/document.model';
import { CompanyPanel, CompanyPanelSummary } from '../../../../core/models/panel.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { CertificateApi } from '../../../../core/services/api/certificate.api';
import { PanelApi } from '../../../../core/services/api/panel.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { PlanCapacitiesService } from '../../../../core/services/subscription/plan-capacities.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import {
  notifyRenewal,
  daysForExpire,
  dueDate,
  expirationText,
} from '../../../../core/utils/renewal';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Panel principal alimentado por datos reales de la API. */
@Component({
  selector: 'app-dashboard',
  imports: [TxPipe, DatePipe, DecimalPipe, RouterLink, IconComponent],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  protected readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PanelApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificateApi = inject(CertificateApi);
  private readonly capacities = inject(PlanCapacitiesService);

  protected readonly permissions = PERMISSIONS;
  protected readonly statusView = statusView;
  protected readonly statusLabels = statusLabels;
  protected readonly paths: Record<string, string> = {
    '01': '/sales/documents/invoices',
    '03': '/sales/documents/receipts',
    '07': '/sales/documents/credit-notes',
    '08': '/sales/documents/debit-notes',
  };
  protected readonly panel = signal<CompanyPanel | null>(null);
  protected readonly multicompany = signal<CompanyPanelSummary[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly greeting = greetingByHour(new Date().getHours());
  protected readonly week = computed(() => {
    const sales = this.panel()?.weekSales ?? [];
    const max = Math.max(...sales.map((sale) => sale.total), 1);
    return sales.map((sale) => ({ ...sale, high: Math.round((sale.total / max) * 100) }));
  });

  /**
   * Lo que falta para emitir (series de factura y boleta, certificado digital), para quien administra la empresa: lo
   * que se dejó para después en el asistente de inicio se recuerda aquí hasta completarlo.
   */
  protected readonly missing = signal<string[]>([]);

  /** Aviso de renovación para quien administra la empresa, desde 7 días antes del fin del período pagado. */
  protected readonly renewal = computed(() => {
    const plan = this.capacities.plan();
    const days = daysForExpire(plan);
    if (!plan?.endDate || !notifyRenewal(days) || !this.can(PERMISSIONS.companyEdit)) {
      return null;
    }
    return { text: expirationText(days), date: dueDate(plan.endDate) };
  });

  constructor() {
    this.reviewSettings();
    this.load();
  }

  /** La API manda la ruta de la alerta con su filtro ("/sales/documents/credit-notes?status=Rejected"). */
  protected alertPath(path: string): { path: string; query: Record<string, string> } {
    const [trail, query] = path.split('?');
    return { path: trail, query: Object.fromEntries(new URLSearchParams(query ?? '')) };
  }

  protected can(permission: string): boolean {
    return this.auth.hasPermission(permission);
  }

  protected reload(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getCompany().subscribe({
      next: (panel) => {
        this.panel.set(panel);
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(errorMessage(error));
        this.loading.set(false);
      },
    });
    this.api
      .getMulticompany()
      .subscribe({ next: (companies) => this.multicompany.set(companies) });
  }

  private reviewSettings(): void {
    if (!this.session.activeCompany() || !this.can(PERMISSIONS.companyEdit)) {
      return;
    }
    const missing = new Set<string>();
    const publish = () => this.missing.set([...missing]);
    this.seriesApi.list().subscribe({
      next: (series) => {
        const types = new Set(series.filter((s) => s.active).map((s) => s.documentType));
        if (!types.has('01') || !types.has('03')) missing.add(tx('dashboard.invoiceReceiptSeries'));
        publish();
      },
    });
    this.certificateApi.get().subscribe({
      next: (c) => {
        if (!c.configured) missing.add(tx('dashboard.digitalCertificateSolPassword'));
        publish();
      },
    });
  }
}

/** Saludo según la hora local. */
export function greetingByHour(hour: number): string {
  if (hour >= 5 && hour < 12) {
    return tx('dashboard.goodMorning');
  }
  return hour >= 12 && hour < 19 ? tx('dashboard.goodAfternoon') : tx('dashboard.goodEvening');
}
