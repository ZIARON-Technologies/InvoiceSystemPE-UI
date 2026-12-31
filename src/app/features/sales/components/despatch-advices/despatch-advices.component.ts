import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { Page } from '../../../../core/models/customer.model';
import {
  DespatchAdviceStatus,
  DESPATCH_ADVICE_STATUS_FILTER,
  DespatchAdviceDetail,
  DespatchAdviceSummary,
  DespatchAdviceType,
  despatchAdviceNumber,
  despatchAdviceStatusView,
} from '../../../../core/models/despatch-advice.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { DespatchAdvicesApi } from '../../../../core/services/api/despatch-advices.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { DatePickerComponent } from '../../../../shared/components/date-picker/date-picker.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { DespatchAdviceDetailComponent } from '../despatch-advice-detail/despatch-advice-detail.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
const SIZE = 15;

/**
 * Guías de remisión de la empresa activa: búsqueda por serie o destinatario, filtros por tipo, estado y fechas
 * del traslado, semáforo de SUNAT y detalle en una ventana con enviar y descargas.
 */
@Component({
  selector: 'app-despatch-advices',
  imports: [TxPipe, 
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    ModalComponent,
    DatePickerComponent,
    DespatchAdviceDetailComponent,
  ],
  templateUrl: './despatch-advices.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DespatchAdvicesComponent {
  private readonly api = inject(DespatchAdvicesApi);
  private readonly auth = inject(AuthService);

  protected readonly statuses = DESPATCH_ADVICE_STATUS_FILTER;
  protected readonly statusView = despatchAdviceStatusView;
  protected readonly number = despatchAdviceNumber;
  protected readonly canIssue = computed(() => this.auth.hasPermission(PERMISSIONS.issueDespatchAdvices));

  protected readonly search = signal('');
  protected readonly type = signal<DespatchAdviceType | ''>('');
  protected readonly status = signal<DespatchAdviceStatus | ''>('');
  protected readonly from = new FormControl<string | null>(null);
  protected readonly until = new FormControl<string | null>(null);
  protected readonly pageNumber = signal(1);
  protected readonly page = signal<Page<DespatchAdviceSummary> | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly filtered = computed(
    () => !!(this.search() || this.type() || this.status() || this.dateHas()),
  );
  protected readonly dateFrom = signal<string | null>(null);
  protected readonly dateUntil = signal<string | null>(null);
  private readonly dateHas = computed(() => !!(this.dateFrom() || this.dateUntil()));
  protected readonly pagesTotal = computed(() => {
    const p = this.page();
    return p ? Math.max(1, Math.ceil(p.total / p.size)) : 1;
  });
  protected readonly range = computed(() => {
    const p = this.page();
    if (!p || p.total === 0) {
      return '';
    }
    const start = (p.pageNumber - 1) * p.size + 1;
    return tx('sales.of2', { start: start, items: start + p.items.length - 1, total: p.total });
  });

  protected readonly isOpen = signal(false);
  protected readonly detail = signal<DespatchAdviceDetail | null>(null);
  protected readonly loadingDetail = signal(false);
  protected readonly detailError = signal<string | null>(null);

  private readonly query$ = new Subject<number>();

  constructor() {
    this.query$
      .pipe(
        switchMap((wait) =>
          of(null).pipe(
            debounceTime(wait),
            tap(() => this.loading.set(true)),
            switchMap(() =>
              this.api
                .search({
                  type: this.type(),
                  status: this.status(),
                  from: this.from.value ?? '',
                  until: this.until.value ?? '',
                  search: this.search(),
                  page: this.pageNumber(),
                  size: SIZE,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.loadError.set(errorMessage(error, tx('sales.weCouldNotLoadDespatch')));
                    return of(null);
                  }),
                ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        if (page) {
          this.loadError.set(null);
          this.page.set(page);
        }
      });
    for (const control of [this.from, this.until]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.dateFrom.set(this.from.value || null);
        this.dateUntil.set(this.until.value || null);
        this.pageNumber.set(1);
        this.reload();
      });
    }
    this.reload();
  }

  protected reload(wait = 0): void {
    this.query$.next(wait);
  }

  protected filter(field: 'search' | 'type' | 'status', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (field === 'search') {
      this.search.set(value);
    } else if (field === 'type') {
      this.type.set(value as DespatchAdviceType | '');
    } else {
      this.status.set(value as DespatchAdviceStatus | '');
    }
    this.pageNumber.set(1);
    this.reload(field === 'search' ? 300 : 0);
  }

  protected clear(): void {
    this.search.set('');
    this.type.set('');
    this.status.set('');
    this.from.setValue(null, { emitEvent: false });
    this.until.setValue(null, { emitEvent: false });
    this.dateFrom.set(null);
    this.dateUntil.set(null);
    this.pageNumber.set(1);
    this.reload();
  }

  protected irA(page: number): void {
    this.pageNumber.set(Math.min(Math.max(1, page), this.pagesTotal()));
    this.reload();
  }

  protected view(despatchAdvice: DespatchAdviceSummary): void {
    this.detail.set(null);
    this.detailError.set(null);
    this.loadingDetail.set(true);
    this.isOpen.set(true);
    this.api.get(despatchAdvice.publicId).subscribe({
      next: (detail) => {
        this.loadingDetail.set(false);
        this.detail.set(detail);
      },
      error: (error: unknown) => {
        this.loadingDetail.set(false);
        this.detailError.set(errorMessage(error, tx('sales.weCouldNotOpenDespatch')));
      },
    });
  }

  protected onUpdate(detail: DespatchAdviceDetail): void {
    this.detail.set(detail);
    this.reload();
  }

  protected titleDetail(): string {
    const d = this.detail();
    return d ? tx('sales.despatchAdvice2', { d: despatchAdviceNumber(d) }) : tx('sales.despatchAdvice');
  }
}
