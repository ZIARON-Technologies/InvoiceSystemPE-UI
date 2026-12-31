import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { Page, SHORT_DOCUMENT_TYPE } from '../../../../core/models/customer.model';
import {
  DocumentDetail,
  DocumentSummary,
  STATUS_FILTER,
  STATE_FILTER,
  DOCUMENT_TYPE_NAME,
  statusLabels,
  statusView,
} from '../../../../core/models/document.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { DocumentsApi } from '../../../../core/services/api/documents.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday } from '../../../../core/utils/dates';
import { DateRangePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { DocumentDetailComponent } from '../document-detail/document-detail.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
const SIZE = 15;

/**
 * Facturas o boletas de la empresa activa (el tipo llega por la ruta, `data.tipoDocumento`): búsqueda por
 * número o cliente, filtro por estado y fechas, semáforo de SUNAT y detalle en una ventana con descargas y
 * reenviar.
 */
@Component({
  selector: 'app-documents',
  imports: [TxPipe, 
    RouterLink,
    CurrencyPipe,
    DatePipe,
    FormsModule,
    DateRangePickerComponent,
    IconComponent,
    ModalComponent,
    DocumentDetailComponent,
  ],
  templateUrl: './documents.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsComponent implements OnInit {
  private readonly api = inject(DocumentsApi);
  private readonly auth = inject(AuthService);

  /** Tipo de comprobante de la lista (01 factura, 03 boleta), desde `data` de la ruta. */
  readonly documentType = input.required<string>();
  private readonly path = inject(ActivatedRoute);

  protected readonly statuses = STATUS_FILTER;
  /** En las notas no se ofrece "con nota de crédito/débito": SUNAT no admite notas sobre notas. */
  protected readonly states = computed(() =>
    STATE_FILTER.filter(
      (s) => !s.originalOnly || ['01', '03'].includes(this.documentType()),
    ),
  );
  protected readonly isNote = computed(() => ['07', '08'].includes(this.documentType()));
  protected readonly shortType = SHORT_DOCUMENT_TYPE;
  protected readonly statusView = statusView;
  protected readonly statusLabels = statusLabels;
  protected readonly canIssue = computed(() =>
    this.auth.hasPermission(PERMISSIONS.documentsIssue),
  );
  protected readonly pluralName = computed(
    () =>
      ({ '01': 'invoices', '03': 'receipts', '07': tx('sales.creditNotes2'), '08': tx('sales.debitNotes2') })[
        this.documentType()
      ] ?? 'comprobantes',
  );

  protected readonly search = signal('');
  protected readonly status = signal('');
  protected readonly state = signal('');
  protected readonly from = signal('');
  protected readonly until = signal('');
  protected readonly today = peruToday();
  /** Período del filtro para el selector de rango (vacío: sin filtro de fechas). */
  protected readonly period = computed(() => ({
    start: this.from() || null,
    end: this.until() || null,
  }));
  protected readonly pageNumber = signal(1);
  protected readonly page = signal<Page<DocumentSummary> | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly filtered = computed(
    () => !!(this.search() || this.status() || this.state() || this.from() || this.until()),
  );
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

  // Detalle
  protected readonly isOpen = signal(false);
  protected readonly detail = signal<DocumentDetail | null>(null);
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
                  documentType: this.documentType(),
                  status: this.status(),
                  from: this.from(),
                  until: this.until(),
                  search: this.search(),
                  state: this.state(),
                  page: this.pageNumber(),
                  size: SIZE,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.loadError.set(
                      errorMessage(error, tx('sales.weCouldNotLoadDocuments')),
                    );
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
  }

  /** El tipo llega como input de la ruta: la primera consulta se hace cuando ya está asignado. */
  ngOnInit(): void {
    // Filtros que llegan en la dirección (desde el panel o el reporte): `?status=Rejected`, `?search=F001-25`.
    const query = this.path.snapshot.queryParamMap;
    this.status.set(query.get('status') ?? '');
    this.search.set(query.get('search') ?? '');
    this.reload();
  }

  protected reload(wait = 0): void {
    this.query$.next(wait);
  }

  protected filter(field: 'search' | 'status' | 'state', event: Event): void {
    this[field].set((event.target as HTMLInputElement | HTMLSelectElement).value);
    this.pageNumber.set(1);
    this.reload(field === 'search' ? 300 : 0);
  }

  /** Rango elegido en el selector: filtra cuando tiene ambas fechas o queda vacío. */
  protected filterRange(value: { start: string | null; end: string | null } | null): void {
    const from = value?.start ?? '';
    const until = value?.end ?? '';
    if ((from && !until) || (from === this.from() && until === this.until())) {
      return;
    }
    this.from.set(from);
    this.until.set(until);
    this.pageNumber.set(1);
    this.reload();
  }

  protected clear(): void {
    this.search.set('');
    this.status.set('');
    this.state.set('');
    this.from.set('');
    this.until.set('');
    this.pageNumber.set(1);
    this.reload();
  }

  protected irA(page: number): void {
    this.pageNumber.set(Math.min(Math.max(1, page), this.pagesTotal()));
    this.reload();
  }

  protected view(document: DocumentSummary): void {
    this.detail.set(null);
    this.detailError.set(null);
    this.loadingDetail.set(true);
    this.isOpen.set(true);
    this.api.get(document.publicId).subscribe({
      next: (detail) => {
        this.loadingDetail.set(false);
        this.detail.set(detail);
      },
      error: (error: unknown) => {
        this.loadingDetail.set(false);
        this.detailError.set(errorMessage(error, tx('sales.weCouldNotOpenDocument')));
      },
    });
  }

  /** Tras reenviar desde el detalle: se actualiza la ventana y la fila de la lista. */
  protected onUpdate(detail: DocumentDetail): void {
    this.detail.set(detail);
    this.reload();
  }

  protected titleDetail(): string {
    const d = this.detail();
    return d
      ? `${DOCUMENT_TYPE_NAME[d.documentType] ?? 'Comprobante'} ${d.seriesNumber}`
      : tx('common.document');
  }

  protected symbol(currency: string): string {
    return currency === 'USD' ? 'US$ ' : 'S/ ';
  }
}
