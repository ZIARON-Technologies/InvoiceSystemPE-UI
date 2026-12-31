import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, FormBuilder } from '@angular/forms';

import { DocumentSeriesData, Series, TypeSeries, completeNumber } from '../../../../core/models/series.model';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError } from '../../../../core/utils/forms';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
@Component({
  selector: 'app-series',
  imports: [TxPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './series.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeriesComponent {
  private readonly api = inject(SeriesApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly completeNumber = completeNumber;
  protected readonly series = signal<Series[]>([]);
  protected readonly types = signal<TypeSeries[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);
  /** Ejemplo de código según el tipo: la primera letra la fija SUNAT (F, B, T o V). */
  protected readonly exampleSeries: Record<string, string> = {
    '01': 'F001',
    '03': 'B001',
    '07': 'F001',
    '08': 'F001',
    '09': 'T001',
    '31': 'V001',
  };
  protected readonly form = this.fb.nonNullable.group({
    documentType: ['', Validators.required],
    code: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{4}$/)]],
    lastNumber: [0, [Validators.required, Validators.min(0), Validators.max(99999998)]],
  });

  constructor() {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: (series) => {
        this.series.set(series);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, tx('series.weCouldNotLoadSeries')));
        this.loading.set(false);
      },
    });
    this.api.documentTypes().subscribe({ next: (types) => this.types.set(types) });
  }

  protected open(): void {
    this.form.reset({ documentType: '', code: '', lastNumber: 0 });
    this.sent.set(false);
    this.isOpen.set(true);
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    if (this.form.invalid || this.saving()) return;
    const value = this.form.getRawValue();
    const data: DocumentSeriesData = { ...value, code: value.code.trim().toUpperCase() };
    const confirmed = await this.confirm.ask({
      title: tx('series.createSeries2'),
      message: tx('series.seriesWillCreatedAfterwardsWill', { code: data.code }),
      accept: tx('series.yesCreateSeries'),
    });
    if (!confirmed) return;
    this.saving.set(true);
    this.api.create(data).subscribe({
      next: (series) => {
        this.saving.set(false);
        this.isOpen.set(false);
        const type = series.nameDocumentType.toLowerCase();
        const next = completeNumber(series.code, series.numberNext);
        this.toast.show(
          series.lastNumber > 0
            ? tx('series.seriesCreatedNextWill', { code: series.code, type: type, next: next })
            : tx('series.seriesCreatedFirstWill', { code: series.code, type: type, next: next }),
          'ok',
        );
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!applyErrorsApi(this.form, error)) this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  protected toggle(series: Series): void {
    this.api.changeStatus(series, !series.active).subscribe({
      next: (updated) => {
        this.series.update((items) =>
          items.map((s) =>
            s.code === updated.code && s.documentType === updated.documentType
              ? updated
              : s,
          ),
        );
        this.toast.show(
          updated.active
            ? tx('series.seriesActivated', { code: updated.code })
            : tx('series.seriesDeactivated', { code: updated.code }),
          'ok',
        );
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }

  protected fieldError(name: 'documentType' | 'code' | 'lastNumber'): string | null {
    return fieldError(this.form.controls[name], this.sent(), {
      required: tx('common.fieldRequired'),
      pattern: tx('series.enterFourLettersNumbers'),
      min: tx('series.must0Greater'),
      max: tx('series.numberTooHigh'),
    });
  }
}
