import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { CompanyDetail } from '../../../../core/models/company.model';
import { CertificateApi } from '../../../../core/services/api/certificate.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { applyErrorsApi, fieldError } from '../../../../core/utils/forms';
import { errorMessage } from '../../../../core/utils/api-errors';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import {
  StartStepsComponent,
  START_STEP_TEXTS,
  startSteps,
} from '../../../../shared/components/start-steps/start-steps.component';
import { CertificateComponent } from '../certificate/certificate.component';
import { CompanyFormComponent } from '../company-form/company-form.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Pasos del asistente después de crear la cuenta (el índice coincide con `TEXTOS_PASOS_INICIO`). */
type Step = 'company' | 'series' | 'certificate' | 'ready';
const INDEX: Record<Step, number> = { company: 1, series: 2, certificate: 3, ready: 4 };

/** Factura: F + 3 letras o números. Boleta: B + 3. Igual que la API. */
const SERIES_INVOICE = /^F[A-Z0-9]{3}$/;
const SERIES_RECEIPT = /^B[A-Z0-9]{3}$/;

/**
 * Asistente de inicio, con el mismo marco que crear cuenta (panel oscuro con los pasos a la izquierda): registrar la
 * empresa (obligatorio), crear las series de facturas y boletas y configurar el certificado digital con la clave SOL
 * (estos dos se pueden dejar para después). Se usa para la primera empresa (`/welcome/company`, adonde `authGuard`
 * lleva a toda cuenta sin empresas, también al volver otro día) y para agregar otra empresa
 * (`/choose-company/new`, con `puedeCancelar`). Lo que se deje para después se recuerda en el inicio y en Emitir.
 */
@Component({
  selector: 'app-setup-wizard',
  imports: [TxPipe, 
    ReactiveFormsModule,
    BrandComponent,
    IconComponent,
    StartStepsComponent,
    CompanyFormComponent,
    CertificateComponent,
  ],
  templateUrl: './setup-wizard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetupWizardComponent {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificateApi = inject(CertificateApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /** De la ruta: agregar otra empresa (se puede volver a la lista de empresas). */
  readonly canCancel = input(false);

  protected readonly step = signal<Step>('company');
  /** Pasos dejados para después (índices de `TEXTOS_PASOS_INICIO`). */
  private readonly skipped = signal<number[]>([]);
  protected readonly company = signal<CompanyDetail | null>(null);
  protected readonly listSeries = signal(false);
  protected readonly readyCertificate = signal(false);

  protected readonly year = new Date().getFullYear();
  protected readonly version = environment.appVersion;

  /** Al agregar otra empresa no se muestra el paso de la cuenta (ya existe). */
  private readonly from = computed(() => (this.canCancel() ? 1 : 0));
  protected readonly steps = computed(() =>
    startSteps(INDEX[this.step()], this.skipped(), this.from()),
  );
  /** "Paso 2 de 4", para la barra de avance en celular y tablet. */
  protected readonly progress = computed(() => {
    const total = START_STEP_TEXTS.length - this.from();
    const current = Math.min(INDEX[this.step()], START_STEP_TEXTS.length - 1) - this.from() + 1;
    return { current, total, title: START_STEP_TEXTS[Math.min(INDEX[this.step()], 3)].title };
  });

  protected readonly seriesForm = this.fb.nonNullable.group({
    invoice: ['F001', [Validators.required, Validators.pattern(SERIES_INVOICE)]],
    receipt: ['B001', [Validators.required, Validators.pattern(SERIES_RECEIPT)]],
    lastInvoice: [0, [Validators.min(0), Validators.max(99999998)]],
    lastReceipt: [0, [Validators.min(0), Validators.max(99999998)]],
  });
  protected readonly sentSeries = signal(false);
  protected readonly creatingSeries = signal(false);
  protected readonly seriesError = signal<string | null>(null);
  /** Series que la empresa ya tenía (por ejemplo, si vuelve al paso): no se proponen de nuevo. */
  protected readonly existingSeries = signal<string[]>([]);

  /** La empresa quedó registrada (la sesión ya trabaja con ella): pasa a las series. */
  protected onRegister(company: CompanyDetail): void {
    this.company.set(company);
    this.irA('series');
  }

  protected irA(step: Step): void {
    this.step.set(step);
    if (step === 'series') {
      this.reviewSeries();
    }
    window.scrollTo({ top: 0 });
  }

  /** Deja el paso actual para después y pasa al siguiente. */
  protected skip(): void {
    const current = this.step();
    this.skipped.update((o) => [...o.filter((i) => i !== INDEX[current]), INDEX[current]]);
    this.irA(current === 'series' ? 'certificate' : 'ready');
  }

  protected errorSeries(
    field: 'invoice' | 'receipt' | 'lastInvoice' | 'lastReceipt',
  ): string | null {
    return fieldError(this.seriesForm.controls[field], this.sentSeries(), {
      required: tx('companies.enterSeriesCode'),
      pattern:
        field === 'invoice'
          ? tx('companies.startsFHas4Characters')
          : tx('companies.startsBHas4Characters'),
      min: tx('companies.cannotNegative'),
      max: tx('companies.numberTooLarge'),
    });
  }

  /** Pasa a mayúsculas mientras se escribe el código de la serie. */
  protected uppercase(field: 'invoice' | 'receipt'): void {
    const control = this.seriesForm.controls[field];
    const value = control.value.toUpperCase().replace(/\s/g, '');
    if (value !== control.value) {
      control.setValue(value);
    }
  }

  protected async createSeries(): Promise<void> {
    this.sentSeries.set(true);
    this.seriesError.set(null);
    const existingItems = this.existingSeries();
    const v = this.seriesForm.getRawValue();
    const newItems = [
      { documentType: '01', code: v.invoice, lastNumber: Number(v.lastInvoice) || 0 },
      { documentType: '03', code: v.receipt, lastNumber: Number(v.lastReceipt) || 0 },
    ].filter((s) => !existingItems.includes(s.documentType));
    if (this.seriesForm.invalid || this.creatingSeries()) {
      return;
    }
    if (newItems.length === 0) {
      this.irA('certificate');
      return;
    }
    const ok = await this.confirm.ask({
      title: tx('companies.createSeries2'),
      message: tx('companies.willCreatedAfterwardsWillNot', { join: newItems.map((s) => s.code).join(' y ') }),
      accept: tx('common.yesCreate'),
    });
    if (!ok) return;
    this.creatingSeries.set(true);
    try {
      for (const series of newItems) {
        await firstValueFrom(this.seriesApi.create(series));
        this.existingSeries.update((e) => [...e, series.documentType]);
      }
      this.listSeries.set(true);
      this.skipped.update((o) => o.filter((i) => i !== INDEX.series));
      this.toast.show(tx('companies.seriesCreated'), 'ok');
      this.irA('certificate');
    } catch (error) {
      if (!applyErrorsApi(this.seriesForm, error)) {
        this.seriesError.set(errorMessage(error, tx('companies.weCouldNotCreateSeries')));
      }
    } finally {
      this.creatingSeries.set(false);
    }
  }

  protected onSaveCertificate(): void {
    this.readyCertificate.set(true);
    this.skipped.update((o) => o.filter((i) => i !== INDEX.certificate));
    this.irA('ready');
  }

  protected finish(destination: '/start' | '/sales/issue'): void {
    void this.router.navigateByUrl(destination);
  }

  protected returnCompaniesA(): void {
    void this.router.navigateByUrl('/choose-company');
  }

  protected signOut(): void {
    this.auth.signOut();
  }

  protected readonly canIssue = computed(() => this.listSeries() && this.readyCertificate());

  /** Al llegar a las series, mira si la empresa ya tiene alguna activa de factura o boleta. */
  private reviewSeries(): void {
    this.seriesApi.list().subscribe({
      next: (series) => {
        const activeItems = series.filter((s) => s.active);
        const types = [...new Set(activeItems.map((s) => s.documentType))];
        this.existingSeries.set(types.filter((t) => t === '01' || t === '03'));
        this.listSeries.set(types.includes('01') && types.includes('03'));
      },
      error: () => this.existingSeries.set([]),
    });
    this.certificateApi.get().subscribe({
      next: (c) => this.readyCertificate.set(c.configured),
      error: () => this.readyCertificate.set(false),
    });
  }
}
