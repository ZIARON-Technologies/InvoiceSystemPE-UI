import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import {
  Customer,
  DocumentQuery,
  SHORT_DOCUMENT_TYPE,
} from '../../../../core/models/customer.model';
import {
  IGV_AFFECTATIONS,
  AvailablePrepayment,
  DocumentDetail,
  MAX_DELAY_DAYS,
  IssuanceData,
  PaymentTerms,
  FrequentItem,
  SOLE_WITHHOLDING_MIN,
  CURRENCIES,
  DETRACTION_OPERATION,
  PERCEPTION_OPERATION,
  INTERNAL_SALE_OPERATION,
  PERCEPTION_REGIMES,
  WITHHOLDING_RATE,
  INVOICE_OPERATION_TYPES,
  DocumentType,
  CustomerLastSale,
  isExport,
  resultMessage,
} from '../../../../core/models/document.model';
import { VOIDING_NC_REASONS, PERMISSIONS } from '../../../../core/models/permissions';
import { Product } from '../../../../core/models/product.model';
import { Series, completeNumber } from '../../../../core/models/series.model';
import { CustomersApi } from '../../../../core/services/api/customers.api';
import { DocumentsApi } from '../../../../core/services/api/documents.api';
import { CatalogsApi, SunatCatalogItem } from '../../../../core/services/api/catalogs.api';
import { CertificateApi } from '../../../../core/services/api/certificate.api';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { ProductsApi } from '../../../../core/services/api/products.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { idempotencyNewPassword } from '../../../../core/utils/passwords';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { shortDate, peruToday, addDays } from '../../../../core/utils/dates';
import { fieldError, nullOText } from '../../../../core/utils/forms';
import { formatNumber, readNumber, zeroAGreater } from '../../../../core/utils/numbers';
import { validRuc } from '../../../../core/utils/ruc';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { DocumentDetailComponent } from '../document-detail/document-detail.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Afectaciones onerosas (se cobran): solo ellas admiten descuento; las gratuitas no. */
const AFFECTATIONS_WITH_DISCOUNT = ['10', '20', '30', '40'];

/** Importe de una fila del formulario: cantidad × precio menos el descuento (vista previa; la API calcula el final). */
function itemAmount(item?: { quantity?: string; price?: string; discount?: string }): number {
  const gross = (readNumber(item?.quantity) ?? 0) * (readNumber(item?.price) ?? 0);
  return Math.max(0, gross - (readNumber(item?.discount) ?? 0));
}

/**
 * Validador de la fila: el descuento (importe con IGV) es un número, menor que cantidad × precio, y no va en
 * operaciones gratuitas. Vacío o cero = sin descuento. La API aplica la misma regla.
 */
function itemDiscount(group: AbstractControl): ValidationErrors | null {
  const v = group.value as {
    quantity?: string;
    price?: string;
    discount?: string;
    affectation?: string;
  };
  const discount = readNumber(v.discount);
  if (discount === null) {
    return { discount: tx('sales.enterNumber') };
  }
  if (discount === 0) {
    return null;
  }
  if (!AFFECTATIONS_WITH_DISCOUNT.includes(v.affectation ?? '')) {
    return { discount: tx('sales.freeOperationsDoNotHave') };
  }
  const amount =
    Math.round((readNumber(v.quantity) ?? 0) * (readNumber(v.price) ?? 0) * 100) / 100;
  return discount < amount ? null : { discount: tx('sales.mustLessThanItemAmount') };
}

/** Tasa del IGV para la vista previa del total. El total definitivo lo calcula la API. */
const IGV_RATE = 0.18;

/** Tipos de documento del cliente en una boleta (la factura exige RUC). */
const RECEIPT_DOCUMENTS = [
  { code: '1', name: 'DNI' },
  { code: '6', name: 'RUC' },
  { code: '4', get name() { return tx('common.foreignerIdCard'); } },
  { code: '7', name: 'Pasaporte' },
];

/** Documentos del cliente del exterior en una factura de exportación (no RUC ni DNI). */
const EXPORT_DOCUMENTS = [
  { code: '7', name: 'Pasaporte' },
  { code: '4', get name() { return tx('common.foreignerIdCard'); } },
  { code: '0', get name() { return tx('sales.foreignDoc'); } },
];

/** Afectación de los ítems en una exportación. */
const EXPORT_AFFECTATION = [{ code: '40', get name() { return tx('sales.export'); } }] as const;

/** Cuenta de detracciones: números y guiones (la misma regla que la API). */
const DETRACTION_ACCOUNT = /^\d[\d-]{4,29}$/;

/** Formato del documento del cliente (las mismas reglas que la API). `null` si es correcto. */
export function documentError(type: string, number: string): string | null {
  const n = number.replace(/\s/g, '').toUpperCase();
  if (!n) {
    return type === '6' ? tx('sales.enterCustomerRuc') : tx('common.enterDocumentNumber');
  }
  switch (type) {
    case '6':
      return validRuc(n) ? null : tx('common.rucMustHave11Valid');
    case '1':
      return /^\d{8}$/.test(n) ? null : tx('common.dniMustHave8Digits');
    default:
      return /^[A-Z0-9]{1,12}$/.test(n) ? null : tx('common.enterUp12LettersNumbers');
  }
}

/** Texto que explica de dónde salieron los datos del cliente. */
const SOURCE: Record<DocumentQuery['source'], string> = {
  get Customer() { return tx('sales.registeredCustomer'); },
  get Sunat() { return tx('sales.sunatData'); },
  get Reniec() { return tx('sales.reniecData'); },
};

/** Estado de la búsqueda del documento del cliente. */
type StatusQuery =
  | { type: 'nada' }
  | { type: 'searching' }
  | { type: 'found'; source: string; notice: string | null }
  | { type: 'not-found'; message: string };

/**
 * Emitir factura o boleta, pensado para escribir rápido con el teclado:
 * - Al abrir, el cursor está en la descripción del primer ítem (boleta) o en el RUC del cliente (factura).
 *   La boleta empieza sin cliente ("Identificar al cliente" desmarcado).
 * - Enter pasa al siguiente campo (como Tab). En el documento del cliente, además lo busca.
 * - En el precio del último ítem, Enter agrega otro ítem (cantidad y precio en 0.00). En la descripción de esa
 *   fila nueva todavía vacía, Enter salta al botón Emitir. Ctrl+Enter emite.
 * - Cantidad y precio se escriben libres ("20", "20,5") y al salir del campo quedan con dos decimales.
 * - Una fila sin descripción, con cantidad y precio en cero, no se envía.
 * - Fecha de emisión: hoy por defecto; se puede elegir hasta {@link DIAS_ATRASO_MAXIMO} días atrás (plazo de SUNAT).
 * - Factura: forma de pago al contado o al crédito; al crédito, con sus cuotas (monto y fecha de vencimiento).
 * - El documento del cliente se busca al pulsar Enter o al salir del campo: primero en tus clientes y luego en
 *   SUNAT o RENIEC. Un cliente nuevo queda registrado al emitir.
 * Cada intento lleva una clave de idempotencia: si se corta la conexión y se vuelve a pulsar, no se emite dos veces.
 */
@Component({
  selector: 'app-issue',
  imports: [TxPipe, 
    ReactiveFormsModule,
    RouterLink,
    CurrencyPipe,
    DecimalPipe,
    DatePickerComponent,
    IconComponent,
    DocumentDetailComponent,
  ],
  templateUrl: './issue.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssueComponent {
  private readonly api = inject(DocumentsApi);
  private readonly catalogsApi = inject(CatalogsApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly certificateApi = inject(CertificateApi);
  private readonly companiesApi = inject(CompaniesApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('formElement');
  private readonly buttonIssueOther = viewChild<ElementRef<HTMLButtonElement>>('emitirOtro');

  protected readonly affectations = IGV_AFFECTATIONS;
  protected readonly currencies = CURRENCIES;
  protected readonly receiptDocuments = RECEIPT_DOCUMENTS;
  protected readonly shortType = SHORT_DOCUMENT_TYPE;
  protected readonly canCreateSeries = computed(() =>
    this.auth.hasPermission(PERMISSIONS.companyEdit),
  );

  protected readonly type = signal<DocumentType>('03');
  protected readonly series = signal<Series[]>([]);
  /** La empresa aún no tiene certificado digital: se puede registrar el comprobante, pero no enviarlo a SUNAT. */
  protected readonly withoutCertificate = signal(false);
  /** Última venta al cliente identificado, para repetir sus ítems (null si no hay o aún no se buscó). */
  protected readonly lastSale = signal<CustomerLastSale | null>(null);
  /** Lo que más se vende en la moneda elegida, para agregarlo con un clic. */
  protected readonly frequent = signal<FrequentItem[]>([]);
  private lastSaleDocument = '';
  protected readonly shortDate = shortDate;

  /** Productos activos para completar rápidamente una línea; siempre se puede escribir una línea libre. */
  protected readonly products = signal<Product[]>([]);
  /** Serie elegida en el formulario (como signal, para calcular el número de referencia). */
  private readonly seriesChosen = signal('');
  /** Empresa para la que se emite: se muestra arriba del formulario para no equivocarse. */
  protected readonly company = this.auth.company;
  protected readonly seriesLoading = signal(true);
  /**
   * Siguiente número de la serie elegida, solo como referencia: el número final lo asigna la API al emitir
   * (si otra persona emite antes con la misma serie, a este comprobante le toca el siguiente).
   */
  protected readonly referentialNumber = computed(() => {
    const series = this.series().find(
      (s) => s.documentType === this.type() && s.code === this.seriesChosen(),
    );
    // Solo el correlativo (00000122): la serie ya se ve en su propio campo.
    return series ? completeNumber(series.code, series.numberNext).split('-')[1] : tx('sales.automatic');
  });
  /**
   * Series activas del tipo que se emite. En una nota, solo las que empiezan con la letra del comprobante que
   * modifica (F para facturas, B para boletas), como exige SUNAT.
   */
  protected readonly typeSeries = computed(() => {
    const letter = this.noteSource()?.seriesNumber.charAt(0).toUpperCase();
    return this.series().filter(
      (s) =>
        s.documentType === this.type() &&
        s.active &&
        (!letter || s.code.toUpperCase().startsWith(letter)),
    );
  });

  /** Para el aviso de "sin series": qué serie falta, dicho en palabras. */
  protected readonly missingSeriesName = computed(() => {
    const type = this.type();
    if (type === '07' || type === '08') {
      const note = type === '07' ? tx('sales.creditNotes2') : tx('sales.debitNotes2');
      const receiptOf = this.noteSource()?.seriesNumber.toUpperCase().startsWith('B');
      return receiptOf
        ? tx('sales.receiptsSeriesStartingBExample', { note: note, type: type === '07' ? 'BC01' : 'BD01' })
        : tx('sales.invoicesSeriesStartingFExample', { note: note, type: type === '07' ? 'FC01' : 'FD01' });
    }
    return type === '01' ? tx('sales.electronicInvoices') : tx('sales.electronicReceipts');
  });

  /** Rango permitido para la fecha de emisión (hoy y hasta {@link DIAS_ATRASO_MAXIMO} días atrás). */
  protected readonly today = peruToday();
  protected readonly minDate = addDays(this.today, -MAX_DELAY_DAYS);
  /** Mensajes del selector de la fecha de emisión (fecha escrita fuera del rango permitido). */
  protected readonly dateMessages = {
    dateMin: tx('sales.upDaysBackFrom', { MAX_DELAY_DAYS: MAX_DELAY_DAYS }),
    dateMax: tx('sales.cannotAfterToday'),
  };
  protected readonly delayDays = MAX_DELAY_DAYS;

  protected readonly form = this.fb.nonNullable.group({
    series: ['', Validators.required],
    currency: ['PEN'],
    issueDate: [this.today],
    paymentTerms: ['Cash' as PaymentTerms],
    installments: this.fb.array<ReturnType<IssueComponent['newInstallment']>>([]),
    withCustomer: [false],
    typeCustomer: ['1'],
    numberCustomer: [''],
    customerName: ['', Validators.maxLength(200)],
    customerAddress: ['', Validators.maxLength(250)],
    items: this.fb.array([this.itemNew()]),
    noteReason: ['', Validators.maxLength(500)],
    codeNoteReason: [''],
    // Operaciones de la factura: exportación, detracción, percepción, retención y anticipos.
    operationType: [INTERNAL_SALE_OPERATION],
    exchangeRate: [''],
    detractionCode: [''],
    detractionPercentage: [''],
    accountDetraction: [''],
    detractionPaymentMethod: ['001'],
    perceptionCode: ['51'],
    igvWithholding: [false],
    isPrepayment: [false],
    prepayments: this.fb.nonNullable.control<string[]>([]),
  });
  protected get items(): FormArray {
    return this.form.controls.items;
  }
  protected get installments() {
    return this.form.controls.installments;
  }

  // Cliente: búsqueda por documento y sugerencias por nombre.
  protected readonly query = signal<StatusQuery>({ type: 'nada' });
  protected readonly suggestions = signal<Customer[]>([]);
  private readonly nameSearch$ = new Subject<string>();
  private lastQuery = '';

  protected readonly sent = signal(false);
  protected readonly issuing = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected readonly result = signal<DocumentDetail | null>(null);
  protected readonly noteSource = signal<DocumentDetail | null>(null);
  protected readonly noteReasons = signal<SunatCatalogItem[]>([]);
  private password = idempotencyNewPassword();
  /** La ventana de confirmación está abierta (evita abrir otra con un segundo Ctrl+Enter). */
  private confirming = false;

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Vista previa de los totales (precio con IGV): base, IGV y total. */
  protected readonly totals = computed(() => {
    let total = 0;
    let taxable = 0;
    for (const item of this.values().items ?? []) {
      const line = itemAmount(item);
      total += line;
      if (item?.affectation === '10') {
        taxable += line;
      }
    }
    const igv = taxable - taxable / (1 + IGV_RATE);
    const discounts = (this.values().items ?? []).reduce(
      (sum, item) => sum + (readNumber(item?.discount) ?? 0),
      0,
    );
    return { total, igv, base: total - igv, discounts };
  });
  protected readonly symbol = computed(() => (this.values().currency === 'USD' ? 'US$ ' : 'S/ '));
  protected readonly atCredit = computed(() => this.values().paymentTerms === 'Credit');

  // ---- Operaciones de la factura ----------------------------------------------------------------
  protected readonly operationTypes = INVOICE_OPERATION_TYPES;
  protected readonly perceptionRegimes = PERCEPTION_REGIMES;
  protected readonly withholdingRate = WITHHOLDING_RATE;
  protected readonly detractionGoods = signal<SunatCatalogItem[]>([]);
  protected readonly paymentMethods = signal<SunatCatalogItem[]>([]);
  /** Anticipos del cliente que se pueden descontar (null: todavía no se buscaron). */
  protected readonly availablePrepayments = signal<AvailablePrepayment[] | null>(null);
  protected readonly prepaymentSearching = signal(false);
  private previousOperation = INTERNAL_SALE_OPERATION;
  private companyAccount: string | null = null;

  protected readonly operation = computed(() =>
    this.isInvoice()
      ? (this.values().operationType ?? INTERNAL_SALE_OPERATION)
      : INTERNAL_SALE_OPERATION,
  );
  protected readonly export = computed(() => isExport(this.operation()));
  protected readonly withDetraction = computed(() => this.operation() === DETRACTION_OPERATION);
  protected readonly withPerception = computed(() => this.operation() === PERCEPTION_OPERATION);
  protected readonly withWithholding = computed(
    () => this.operation() === INTERNAL_SALE_OPERATION && !!this.values().igvWithholding,
  );
  protected readonly isPrepayment = computed(() => this.isInvoice() && !!this.values().isPrepayment);
  protected readonly enSoles = computed(() => (this.values().currency ?? 'PEN') === 'PEN');
  protected readonly itemAffectations = computed(() =>
    this.export() ? EXPORT_AFFECTATION : IGV_AFFECTATIONS,
  );
  /** Anticipos elegidos para descontar. */
  protected readonly chosenPrepayments = computed(() => {
    const ids = this.isInvoice() && !this.isPrepayment() ? (this.values().prepayments ?? []) : [];
    return (this.availablePrepayments() ?? []).filter((a) => ids.includes(a.publicId));
  });
  /** Importe a pagar: el total menos los anticipos descontados. */
  protected readonly totalAPay = computed(() =>
    Math.max(0, this.totals().total - this.chosenPrepayments().reduce((s, a) => s + a.total, 0)),
  );
  /** IGV de la factura: con anticipos se calcula sobre la base que queda (se descuenta el IGV del anticipo). */
  protected readonly igvAPay = computed(() =>
    Math.max(
      0,
      this.totals().igv -
        this.chosenPrepayments().reduce((s, a) => s + (a.total - a.saleValue), 0),
    ),
  );
  /** Tipo de cambio escrito (null si falta o no aplica). */
  private readonly exchangeRate = computed(() =>
    this.enSoles() ? 1 : readNumber(this.values().exchangeRate ?? ''),
  );
  /** Vista previa de la detracción en soles (redondeada sin decimales, como se deposita). */
  protected readonly detractionAmount = computed(() => {
    const percentage = readNumber(this.values().detractionPercentage ?? '');
    const change = this.exchangeRate();
    if (!this.withDetraction() || percentage === null || change === null) {
      return null;
    }
    return Math.round((this.totalAPay() * change * percentage) / 100);
  });
  /** Vista previa de la percepción en soles. */
  protected readonly perceptionAmount = computed(() => {
    const rate = PERCEPTION_REGIMES.find(
      (r) => r.code === this.values().perceptionCode,
    )?.rate;
    const change = this.exchangeRate();
    if (!this.withPerception() || rate === undefined || change === null) {
      return null;
    }
    return Math.round(this.totalAPay() * change * rate) / 100;
  });
  /** Vista previa de la retención (en la moneda de la factura). */
  protected readonly withholdingAmount = computed(() =>
    this.withWithholding() ? Math.round(this.totalAPay() * WITHHOLDING_RATE) / 100 : 0,
  );
  /** Lo que el cliente paga al crédito: total menos anticipos, detracción y retención. */
  protected readonly pendingNet = computed(() => {
    const change = this.exchangeRate();
    const detraction =
      this.detractionAmount() !== null && change ? this.detractionAmount()! / change : 0;
    return Math.max(0, this.totalAPay() - detraction - this.withholdingAmount());
  });
  /** Suma de las cuotas, para compararla con el total. */
  protected readonly installmentSum = computed(() =>
    (this.values().installments ?? []).reduce((sum, c) => sum + (readNumber(c?.amount) ?? 0), 0),
  );

  constructor() {
    // Solo quien administra la empresa puede consultar el certificado (y configurarlo).
    if (this.canCreateSeries()) {
      this.certificateApi.get().subscribe({
        next: (c) => this.withoutCertificate.set(!c?.configured),
      });
    }
    this.productsApi
      .search({ search: '', includeInactive: false, page: 1, size: 100 })
      .subscribe({
        next: (page) => this.products.set(page.items),
        error: () => this.products.set([]),
      });
    // El aviso general se quita en cuanto el usuario corrige algo.
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.errors().length > 0 && !this.issuing() && this.errors.set([]));

    // Si cambia el tipo o el número del documento, la búsqueda anterior ya no vale.
    this.form.controls.numberCustomer.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.query().type !== 'searching') {
        this.query.set({ type: 'nada' });
      }
      this.lastSale.set(null);
      this.lastSaleDocument = '';
    });

    // Los ítems frecuentes dependen de la moneda (sus precios están en ella).
    this.loadFrequent(this.form.controls.currency.value);
    this.form.controls.currency.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((currency) => this.loadFrequent(currency));

    // Los anticipos son del cliente y la moneda: si cambian, hay que volver a buscarlos.
    for (const control of [this.form.controls.numberCustomer, this.form.controls.currency]) {
      control.valueChanges.pipe(distinctUntilChanged(), takeUntilDestroyed()).subscribe(() => {
        if (this.availablePrepayments() !== null) {
          this.availablePrepayments.set(null);
          this.form.controls.prepayments.setValue([]);
        }
      });
    }

    this.loadSeries();
    const source = this.route.snapshot.queryParamMap.get('source');
    const noteType = this.route.snapshot.queryParamMap.get('type');
    const isNote = !!source && (noteType === '07' || noteType === '08');
    // Facturas y boletas, y notas, tienen permisos distintos: sin el que corresponde no se abre el formulario.
    if (!this.auth.hasPermission(isNote ? PERMISSIONS.notesIssue : PERMISSIONS.documentsIssue)) {
      this.toast.show(
        isNote
          ? tx('sales.roleCannotIssueCreditDebit')
          : tx('sales.roleOnlyIssuesNotesOpen'),
        'err',
      );
      void this.router.navigate(['/sales/documents/invoices']);
      return;
    }
    if (isNote) {
      this.api.get(source).subscribe({
        next: (c) => this.loadNote(c, noteType as DocumentType),
        error: () => this.toast.show(tx('sales.weCouldNotLoadOriginal'), 'err'),
      });
    }
    // Al cambiar de serie se vuelve a consultar su siguiente número (pudo emitirse otro mientras tanto).
    this.form.controls.series.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((series) => {
        this.seriesChosen.set(series);
        this.loadSeries();
      });

    this.nameSearch$
      .pipe(
        debounceTime(250),
        switchMap((text) =>
          text.trim().length < 3
            ? of([])
            : this.customersApi
                .search({ search: text, includeInactive: false, page: 1, size: 6 })
                .pipe(
                  map((page) => page.items),
                  catchError(() => of([])),
                ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((customers) => this.suggestions.set(customers));

    // Con una sola cuota que no se tocó a mano, su monto sigue al total (al crédito sin repartir).
    this.form.controls.items.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => queueMicrotask(() => this.syncUniqueInstallment()));

    // Al marcar "Identificar al cliente", el cursor va al documento.
    this.form.controls.withCustomer.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((withItem) => withItem && this.focus('issue-customer-number'));

    // Listo para escribir: la boleta empieza por lo que se vende.
    afterNextRender(() => this.focus('item-desc-0'));
  }

  /** Carga las series (y el siguiente número de cada una, que se muestra como referencia). */
  private loadSeries(): void {
    this.seriesApi.list().subscribe({
      next: (series) => {
        this.series.set(series);
        this.seriesLoading.set(false);
        this.chooseSeries();
      },
      error: (error: unknown) => {
        this.seriesLoading.set(false);
        this.errors.set([errorMessage(error, tx('sales.weCouldNotLoadSeries'))]);
      },
    });
  }

  protected changeType(type: DocumentType): void {
    if (this.type() === type) {
      return;
    }
    this.type.set(type);
    this.chooseSeries();
    // La factura siempre lleva cliente con RUC.
    if (type === '01') {
      if (this.form.controls.typeCustomer.value !== '6') {
        this.form.patchValue({
          typeCustomer: '6',
          numberCustomer: '',
          customerName: '',
          customerAddress: '',
        });
      }
      this.form.controls.withCustomer.setValue(true, { emitEvent: false });
    } else {
      // Las operaciones de la factura (exportación, detracción…) no pasan a la boleta.
      if (this.form.controls.operationType.value !== INTERNAL_SALE_OPERATION) {
        this.form.controls.operationType.setValue(INTERNAL_SALE_OPERATION);
        this.onChangeOperation();
      }
      // La boleta empieza sin cliente y, si se identifica, con DNI: el cliente de la factura
      // (con RUC) no pasa a la boleta. Si el usuario escribe un RUC, se detecta solo.
      const c = this.form.controls;
      c.withCustomer.reset(false, { emitEvent: false });
      c.typeCustomer.reset('1', { emitEvent: false });
      c.numberCustomer.reset('', { emitEvent: false });
      c.customerName.reset('', { emitEvent: false });
      c.customerAddress.reset('', { emitEvent: false });
      this.lastQuery = '';
      if (this.form.controls.paymentTerms.value === 'Credit') {
        // La boleta siempre es al contado.
        this.changePaymentTerms('Cash');
      }
    }
    this.errors.set([]);
    this.focus(type === '01' ? 'issue-customer-number' : 'item-desc-0');
  }

  protected isInvoice(): boolean {
    return this.type() === '01';
  }

  protected isNote(): boolean {
    return this.type() === '07' || this.type() === '08';
  }

  protected withCustomer(): boolean {
    return this.isInvoice() || this.form.controls.withCustomer.value;
  }

  /** Con RUC (factura, o boleta a una empresa) se pide la razón social; con DNI u otro documento, el nombre. */
  protected isRuc(): boolean {
    return this.customerDocumentType() === '6';
  }

  protected customerDocumentType(): string {
    return this.isInvoice() && !this.export() ? '6' : this.form.controls.typeCustomer.value;
  }

  /** Documentos que se pueden elegir para el cliente (boleta, o factura de exportación). */
  protected customerDocuments() {
    return this.export() ? EXPORT_DOCUMENTS : RECEIPT_DOCUMENTS;
  }

  // ---- Operaciones de la factura ----------------------------------------------------------------

  /**
   * Al cambiar el tipo de operación se ajusta lo que depende de él: en una exportación los ítems van como
   * "Exportación" y el cliente es del exterior; con percepción, la factura es al contado; con detracción se
   * cargan los catálogos y se propone la cuenta de la empresa.
   */
  protected onChangeOperation(): void {
    const current = this.form.controls.operationType.value;
    const before = this.previousOperation;
    this.previousOperation = current;
    const c = this.form.controls;
    if (isExport(current) !== isExport(before)) {
      const exports = isExport(current);
      for (const item of this.items.controls) {
        const affectation = item.get('affectation');
        if (exports || affectation?.value === '40') {
          affectation?.setValue(exports ? '40' : '10');
        }
      }
      c.typeCustomer.setValue(exports ? '7' : '6');
      c.numberCustomer.setValue('');
      c.customerName.setValue('');
      c.customerAddress.setValue('');
      this.lastQuery = '';
      this.query.set({ type: 'nada' });
    }
    if (current !== INTERNAL_SALE_OPERATION) {
      c.igvWithholding.setValue(false);
    }
    if (current === PERCEPTION_OPERATION && c.paymentTerms.value === 'Credit') {
      this.changePaymentTerms('Cash');
    }
    if (current === DETRACTION_OPERATION) {
      this.prepareDetraction();
    }
  }

  private prepareDetraction(): void {
    if (this.detractionGoods().length === 0) {
      this.catalogsApi
        .get('54')
        .subscribe({ next: (c) => this.detractionGoods.set(c.items) });
      this.catalogsApi.get('59').subscribe({ next: (c) => this.paymentMethods.set(c.items) });
    }
    if (this.companyAccount === null) {
      this.companiesApi.getCurrent().subscribe({
        next: (e) => {
          this.companyAccount = e.detractionAccount ?? '';
          if (!this.form.controls.accountDetraction.value) {
            this.form.controls.accountDetraction.setValue(this.companyAccount);
          }
        },
      });
    } else if (!this.form.controls.accountDetraction.value) {
      this.form.controls.accountDetraction.setValue(this.companyAccount);
    }
  }

  /** Busca las facturas de anticipo del cliente (misma moneda) que todavía no se descontaron. */
  protected searchPrepayments(): void {
    const ruc = this.form.controls.numberCustomer.value.replace(/\s/g, '');
    if (!validRuc(ruc)) {
      this.form.controls.numberCustomer.markAsDirty();
      this.toast.show(tx('sales.firstEnterCustomerRuc'), 'info');
      return;
    }
    this.prepaymentSearching.set(true);
    this.api.availablePrepayments(ruc, this.form.controls.currency.value).subscribe({
      next: (list) => {
        this.prepaymentSearching.set(false);
        this.availablePrepayments.set(list);
        this.form.controls.prepayments.setValue([]);
      },
      error: (error: unknown) => {
        this.prepaymentSearching.set(false);
        this.toast.show(errorMessage(error, tx('sales.weCouldNotFindPrepayments')), 'err');
      },
    });
  }

  protected chosenPrepayment(publicId: string): boolean {
    return this.form.controls.prepayments.value.includes(publicId);
  }

  protected togglePrepayment(publicId: string): void {
    const current = this.form.controls.prepayments.value;
    this.form.controls.prepayments.setValue(
      current.includes(publicId)
        ? current.filter((id) => id !== publicId)
        : [...current, publicId],
    );
    queueMicrotask(() => this.syncUniqueInstallment());
  }

  /** Error de un dato de las operaciones de la factura (al intentar emitir o después de cambiarlo). */
  protected operationError(
    field:
      | 'exchangeRate'
      | 'detractionCode'
      | 'detractionPercentage'
      | 'accountDetraction'
      | 'igvWithholding',
  ): string | null {
    const control = this.form.controls[field];
    if (!this.isInvoice() || !(this.sent() || control.dirty)) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    const value = String(control.value ?? '').trim();
    switch (field) {
      case 'exchangeRate': {
        if (this.enSoles()) {
          return null;
        }
        const change = readNumber(value);
        if (value && (change === null || change <= 0 || change > 99.999)) {
          return tx('sales.enterExchangeRateGreaterThan');
        }
        const required = this.withDetraction() || this.withPerception() || this.withWithholding();
        return required && !value
          ? tx('sales.enterExchangeRateDetractionPerception')
          : null;
      }
      case 'detractionCode':
        return this.withDetraction() && !value
          ? tx('sales.chooseGoodServiceSubjectDetraction')
          : null;
      case 'detractionPercentage': {
        const percentage = readNumber(value);
        return this.withDetraction() && (percentage === null || percentage <= 0 || percentage > 100)
          ? tx('sales.enterDetractionPercentageExample12')
          : null;
      }
      case 'accountDetraction':
        return this.withDetraction() && !DETRACTION_ACCOUNT.test(value)
          ? tx('sales.enterBancoDeLaNaci')
          : null;
      case 'igvWithholding': {
        const change = this.exchangeRate();
        return this.withWithholding() &&
          change !== null &&
          this.totalAPay() * change <= SOLE_WITHHOLDING_MIN
          ? tx('sales.withholdingOnlyAppliesOperationsOver', { SOLE_WITHHOLDING_MIN: SOLE_WITHHOLDING_MIN })
          : null;
      }
    }
  }

  private operationErrorHas(): boolean {
    return (
      [
        'exchangeRate',
        'detractionCode',
        'detractionPercentage',
        'accountDetraction',
        'igvWithholding',
      ] as const
    ).some((field) => this.operationError(field) !== null);
  }

  // ---- Teclado --------------------------------------------------------------------------------

  /**
   * Enter pasa al siguiente campo; en el precio del último ítem agrega otro. Ctrl+Enter emite.
   * En botones y casillas, Enter conserva su comportamiento normal.
   */
  protected onPressEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const field = keyboard.target as HTMLElement;
    if (keyboard.ctrlKey || keyboard.metaKey) {
      keyboard.preventDefault();
      void this.issue();
      return;
    }
    if (
      !(field instanceof HTMLInputElement || field instanceof HTMLSelectElement) ||
      (field as HTMLInputElement).type === 'checkbox'
    ) {
      return;
    }
    keyboard.preventDefault();
    if (field.id === 'issue-customer-number') {
      this.queryDocument();
    }
    const last = this.items.length - 1;
    if (field.id === `item-price-${last}` && this.itemWithData(last)) {
      this.format(last, 'price');
      this.addItem();
      return;
    }
    // Fila nueva que quedó vacía: Enter en su descripción va directo a "Emitir" (la fila no se envía).
    if (field.id === `item-desc-${last}` && last > 0 && !this.itemWithData(last)) {
      this.formElement()?.nativeElement.querySelector<HTMLElement>('button[type=submit]')?.focus();
      return;
    }
    this.focusNext(field);
  }

  /**
   * Al entrar a cantidad o precio (con Enter, Tab o clic) se selecciona todo el número: lo que se escriba lo
   * reemplaza, sin usar Suprimir ni Retroceso. Se espera un instante porque, con el clic, el navegador pone el
   * cursor después del foco y quitaría la selección.
   */
  protected select(event: Event): void {
    const field = event.target as HTMLInputElement;
    const value = field.value;
    field.select();
    setTimeout(() => {
      // Solo si el clic quitó la selección y todavía no se escribió nada.
      if (document.activeElement === field && field.value === value) {
        field.select();
      }
    });
  }

  /**
   * Al salir de cantidad, precio o descuento, el número queda con dos decimales ("20" → "20.00"). Un descuento en
   * cero queda vacío (sin descuento).
   */
  protected format(index: number, field: 'quantity' | 'price' | 'discount'): void {
    const control = this.items.at(index)?.get(field);
    const number = control ? readNumber(control.value) : null;
    if (control && number !== null) {
      control.setValue(field === 'discount' && number === 0 ? '' : formatNumber(control.value));
    }
  }

  private focus(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus());
  }

  private focusNext(current: HTMLElement): void {
    const fields = Array.from(
      this.formElement()?.nativeElement.querySelectorAll<HTMLElement>(
        'input:not([type=checkbox]), select, button[type=submit]',
      ) ?? [],
    ).filter((c) => !(c as HTMLInputElement).disabled && c.offsetParent !== null);
    const next = fields[fields.indexOf(current) + 1];
    next?.focus();
  }

  // ---- Ítems ----------------------------------------------------------------------------------

  protected addItem(): void {
    this.items.push(this.itemNew(this.export() ? '40' : '10'));
    const index = this.items.length - 1;
    // La fila se pinta ya y recibe el foco en el acto: lo que se escriba enseguida va a su descripción.
    this.changes.detectChanges();
    document.getElementById(`item-desc-${index}`)?.focus();
  }

  protected removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
    }
  }

  /**
   * Si la descripción escrita (o elegida de la lista) coincide con un producto guardado, por nombre o por código, copia
   * sus datos comerciales; el usuario aún puede ajustarlos para esta venta. Sin coincidencia queda como línea libre.
   */
  protected completeProduct(index: number): void {
    const item = this.items.at(index);
    const text = String(item.get('description')?.value ?? '')
      .trim()
      .toLowerCase();
    if (!text) return;
    const product = this.products().find(
      (p) => p.description.toLowerCase() === text || p.code.toLowerCase() === text,
    );
    if (!product) return;
    item.patchValue({
      description: product.description,
      price: formatNumber(product.unitPrice),
      affectation: product.igvAffectationType,
    });
  }

  /** Lo que se cobra por la línea: cantidad × precio menos el descuento. */
  protected lineTotal(index: number): number {
    return itemAmount(this.items.at(index).getRawValue());
  }

  /** Error del descuento del ítem (validación del grupo o de la API), con las mismas reglas que los demás campos. */
  protected discountError(index: number): string | null {
    const group = this.items.at(index);
    const control = group.get('discount')!;
    if (!this.sent() && !control.dirty) {
      return null;
    }
    return (
      (control.errors?.['api'] as string | undefined) ??
      (group.errors?.['discount'] as string | undefined) ??
      null
    );
  }

  /** Una fila tiene datos si tiene descripción o una cantidad o un precio distintos de cero. */
  private itemWithData(index: number): boolean {
    const v = this.items.at(index).getRawValue() as {
      description: string;
      quantity: string;
      price: string;
    };
    return (
      v.description.trim() !== '' || readNumber(v.quantity) !== 0 || readNumber(v.price) !== 0
    );
  }

  // ---- Forma de pago y cuotas (factura) ---------------------------------------------------------

  /** Al pasar a crédito se propone una cuota por el total, a 30 días de la emisión. */
  protected changePaymentTerms(form: PaymentTerms): void {
    this.form.controls.paymentTerms.setValue(form);
    this.installments.clear();
    if (form === 'Credit') {
      this.addInstallment();
    }
  }

  /** Nueva cuota por lo que falta cubrir del total, 30 días después de la anterior (o de la emisión). */
  protected addInstallment(): void {
    const last = this.installments.at(this.installments.length - 1)?.getRawValue();
    const remaining = Math.max(0, this.pendingNet() - this.installmentSum());
    const from = last?.dueDate || this.form.controls.issueDate.value || this.today;
    this.installments.push(this.newInstallment(remaining, addDays(from, 30)));
  }

  private syncUniqueInstallment(): void {
    const unique = this.installments.length === 1 ? this.installments.at(0).controls.amount : null;
    if (unique && !unique.dirty) {
      unique.setValue(formatNumber(Math.round(this.pendingNet() * 100) / 100));
    }
  }

  protected removeInstallment(index: number): void {
    this.installments.removeAt(index);
  }

  protected formatInstallment(index: number): void {
    const control = this.installments.at(index)?.controls.amount;
    if (control && readNumber(control.value) !== null) {
      control.setValue(formatNumber(control.value));
    }
  }

  /** Error del monto o la fecha de una cuota (al intentar emitir o después de cambiarla). */
  protected installmentError(index: number, field: 'amount' | 'dueDate'): string | null {
    const control = this.installments.at(index).controls[field];
    if (!this.sent() && !control.dirty) {
      return null;
    }
    if (field === 'amount') {
      return fieldError(control, true, { number: tx('sales.enterNumber'), min: tx('sales.enterAmount') });
    }
    const date = control.value;
    if (!date) {
      return tx('sales.chooseDate');
    }
    return date <= this.form.controls.issueDate.value
      ? tx('sales.mustAfterIssueDate')
      : null;
  }

  /** Problema con las cuotas en conjunto (ninguna, o suman más que el total). */
  protected installmentsError(): string | null {
    if (!this.isInvoice() || !this.atCredit() || !this.sent()) {
      return null;
    }
    if (this.installments.length === 0) {
      return tx('sales.addLeastOneInstallment');
    }
    const total = Math.round(this.pendingNet() * 100);
    return Math.round(this.installmentSum() * 100) > total
      ? this.pendingNet() < this.totals().total
        ? tx('sales.installmentsAddUpMoreThan')
        : tx('sales.installmentsAddUpMoreThan2')
      : null;
  }

  protected dateError(): string | null {
    const control = this.form.controls.issueDate;
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    if (this.errorSelector(control)) {
      return null; // el selector ya muestra su mensaje (fecha incompleta o fuera del rango)
    }
    const date = control.value;
    if (!date) {
      return tx('sales.chooseIssueDate');
    }
    if (date > this.today) {
      return tx('sales.cannotAfterToday');
    }
    return date < this.minDate
      ? tx('sales.upDaysBackFrom2', { delayDays: this.delayDays, minDate: shortDate(this.minDate) })
      : null;
  }

  /** El vencimiento de una cuota es posterior a la fecha de emisión. */
  protected expirationMin(): string {
    return addDays(this.form.controls.issueDate.value || this.today, 1);
  }

  /** Error propio de `app-date-picker` (fecha incompleta, inválida o fuera del rango). */
  private errorSelector(control: AbstractControl): boolean {
    return ['dateFormat', 'dateInvalid', 'dateDisabled', 'dateMin', 'dateMax'].some((password) =>
      control.hasError(password),
    );
  }

  // ---- Cliente --------------------------------------------------------------------------------

  /**
   * Busca el documento escrito (al pulsar Enter o al salir del campo): primero en tus clientes y luego en SUNAT
   * o RENIEC. Si lo encuentra, completa el nombre y la dirección.
   */
  protected queryDocument(): void {
    const number = this.form.controls.numberCustomer.value.replace(/\s/g, '').toUpperCase();
    // En la boleta, el tipo de documento se deduce del número: 11 dígitos de un RUC válido → RUC; 8 → DNI.
    if (!this.isInvoice()) {
      const current = this.form.controls.typeCustomer.value;
      if (current !== '6' && validRuc(number)) {
        this.form.controls.typeCustomer.setValue('6');
      } else if (current === '6' && /^\d{8}$/.test(number)) {
        this.form.controls.typeCustomer.setValue('1');
      }
    }
    const type = this.customerDocumentType();
    const password = `${type}:${number}`;
    if (!number || documentError(type, number) || password === this.lastQuery) {
      return;
    }
    this.lastQuery = password;
    this.query.set({ type: 'searching' });
    this.customersApi.query(type, number).subscribe({
      next: (data) => {
        if (this.lastQuery !== password) {
          return;
        }
        this.form.patchValue(
          { customerName: data.name, customerAddress: data.address ?? '' },
          { emitEvent: true },
        );
        this.query.set({ type: 'found', source: SOURCE[data.source], notice: data.notice });
        this.searchLastSale(number);
      },
      error: (error: unknown) => {
        if (this.lastQuery !== password) {
          return;
        }
        const notFound = error instanceof HttpErrorResponse && error.status === 404;
        const datum = type === '6' ? tx('sales.legalName') : tx('sales.name');
        this.query.set({
          type: 'not-found',
          message: notFound
            ? tx('sales.weCouldNotFindEnter', { datum: datum })
            : tx('sales.weCouldNotLookUp', { datum: datum }),
        });
      },
    });
  }

  protected searchByName(event: Event): void {
    this.nameSearch$.next((event.target as HTMLInputElement).value);
  }

  protected chooseCustomer(customer: Customer): void {
    this.suggestions.set([]);
    this.lastQuery = `${customer.documentType}:${customer.documentNumber}`;
    if (!this.isInvoice()) {
      this.form.controls.typeCustomer.setValue(customer.documentType);
    }
    this.form.patchValue({
      withCustomer: true,
      numberCustomer: customer.documentNumber,
      customerName: customer.name,
      customerAddress: customer.address ?? '',
    });
    this.query.set({ type: 'found', source: SOURCE.Customer, notice: null });
    this.searchLastSale(customer.documentNumber);
  }

  // ---- Atajos: repetir la última venta e ítems frecuentes -------------------------------------

  /** Busca la última venta al cliente; si falla, simplemente no se ofrece repetirla. */
  private searchLastSale(number: string): void {
    if (!number || number === this.lastSaleDocument) return;
    this.lastSaleDocument = number;
    this.api.lastSale(number).subscribe({
      next: (sale) => {
        if (this.lastSaleDocument === number) {
          this.lastSale.set(sale && sale.items.length > 0 ? sale : null);
        }
      },
      error: () => this.lastSale.set(null),
    });
  }

  private loadFrequent(currency: string): void {
    this.api.frequentItems(currency).subscribe({
      next: (items) => this.frequent.set(items),
      error: () => this.frequent.set([]),
    });
  }

  /** Reemplaza los ítems por los de la última venta al cliente (y su moneda); se pueden ajustar antes de emitir. */
  protected async repeatLastSale(): Promise<void> {
    const sale = this.lastSale();
    if (!sale) return;
    const itemHas = this.items.controls.some((_, i) => this.itemWithData(i));
    if (itemHas) {
      const ok = await this.confirm.ask({
        title: tx('sales.repeatLastSale'),
        message: tx('sales.itemsEnteredWillReplacedCan', { items: sale.items.length, seriesNumber: sale.seriesNumber }),
        accept: tx('sales.yesRepeat'),
      });
      if (!ok) return;
    }
    if (sale.currency !== this.form.controls.currency.value) {
      this.form.controls.currency.setValue(sale.currency);
    }
    const exports = this.export();
    this.items.clear();
    for (const item of sale.items) {
      const row = this.itemNew(exports ? '40' : item.igvAffectationType);
      row.patchValue({
        description: item.description,
        quantity: formatNumber(item.quantity),
        price: formatNumber(item.unitPrice),
      });
      this.items.push(row);
    }
    this.toast.show(
      tx('sales.itemsCopiedCheckQuantitiesPrices', { seriesNumber: sale.seriesNumber }),
      'ok',
    );
    this.focus('item-cant-0');
  }

  /** Agrega un ítem frecuente en la fila vacía del final (o en una nueva) con cantidad 1. */
  protected addFrequent(frequent: FrequentItem): void {
    let index = this.items.length - 1;
    if (this.itemWithData(index)) {
      this.addItem();
      index = this.items.length - 1;
    }
    this.items.at(index).patchValue({
      description: frequent.description,
      quantity: formatNumber(1),
      price: formatNumber(frequent.unitPrice),
      affectation: this.export() ? '40' : frequent.igvAffectationType,
    });
    this.focus(`item-cant-${index}`);
  }

  protected closeSuggestions(): void {
    setTimeout(() => this.suggestions.set([]), 150);
  }

  // ---- Errores --------------------------------------------------------------------------------

  protected numberError(): string | null {
    const control = this.form.controls.numberCustomer;
    if (!this.withCustomer() || !(control.dirty || this.sent())) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    return documentError(this.customerDocumentType(), control.value);
  }

  protected nameError(): string | null {
    const control = this.form.controls.customerName;
    if (!this.withCustomer() || !this.sent()) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    if (!control.value.trim()) {
      return this.isRuc()
        ? tx('sales.enterCustomerLegalName')
        : tx('sales.enterCustomerName');
    }
    return control.hasError('maxlength') ? tx('common.tooLong') : null;
  }

  /**
   * Error de un campo del ítem. Se muestra al intentar emitir o después de escribir en él (no solo por pasar
   * por encima con el teclado, que es lo normal al llenar rápido).
   */
  protected errorItem(index: number, field: 'description' | 'quantity' | 'price'): string | null {
    const control = this.items.at(index).get(field)!;
    if (!this.sent() && !control.dirty) {
      return null;
    }
    return fieldError(control, true, {
      required: field === 'description' ? tx('sales.enterWhatSell') : tx('sales.enterNumber'),
      number: tx('sales.enterNumber'),
      min: field === 'quantity' ? tx('sales.enterQuantity') : tx('sales.enterPrice'),
      maxlength: tx('sales.maximum500Characters'),
    });
  }

  protected errorSeries(): string | null {
    return fieldError(this.form.controls.series, this.sent(), { required: tx('sales.chooseSeries') });
  }

  // ---- Emitir ---------------------------------------------------------------------------------

  /**
   * Valida, pide confirmación (una vez emitido y enviado a SUNAT, el comprobante ya no se puede modificar) y
   * emite. Enter en la ventana confirma; Escape o "Revisar" vuelven al formulario sin emitir.
   */
  protected async issue(): Promise<void> {
    if (this.issuing() || this.confirming) {
      return;
    }
    this.removeEmptyItems();
    this.sent.set(true);
    this.errors.set([]);
    this.form.markAllAsTouched();
    const badInstallments =
      this.isInvoice() &&
      this.atCredit() &&
      (this.installmentsError() !== null ||
        this.installments.controls.some(
          (_, i) => this.installmentError(i, 'amount') || this.installmentError(i, 'dueDate'),
        ));
    if (
      this.form.invalid ||
      this.numberError() ||
      this.nameError() ||
      this.dateError() ||
      this.operationErrorHas() ||
      badInstallments
    ) {
      this.errors.set([tx('sales.checkFieldsMarkedRed')]);
      return;
    }

    this.confirming = true;
    const confirmed = await this.confirm.ask(this.confirmationQuestion());
    this.confirming = false;
    if (!confirmed) {
      return;
    }

    this.issuing.set(true);
    this.api.issue(this.data()).subscribe({
      next: (document) => {
        this.issuing.set(false);
        this.result.set(document);
        const message = resultMessage(document);
        this.toast.show(message.text, message.notice);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Enter empieza la siguiente venta sin tocar el mouse.
        setTimeout(() => this.buttonIssueOther()?.nativeElement.focus({ preventScroll: true }));
      },
      error: (error: unknown) => {
        this.issuing.set(false);
        this.showErrors(error);
      },
    });
  }

  /** "¿Emitir la boleta? Se emitirá la boleta por S/ 115.00 y se enviará a SUNAT." */
  private confirmationQuestion() {
    const type = this.isNote()
      ? this.type() === '07'
        ? tx('sales.electronicCreditNote')
        : tx('sales.electronicDebitNote')
      : this.isInvoice()
        ? tx('sales.electronicInvoice')
        : tx('sales.electronicReceipt');
    const date = this.form.controls.issueDate.value;
    const amount = (amount: number, symbol = this.symbol()) =>
      `${symbol}${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const total = amount(this.totalAPay());
    const details: string[] = [];
    if (this.isInvoice()) {
      const operation = INVOICE_OPERATION_TYPES.find((o) => o.code === this.operation());
      if (this.operation() !== INTERNAL_SALE_OPERATION && operation) {
        details.push(operation.name.toLowerCase());
      }
      if (this.detractionAmount() !== null) {
        details.push(tx('sales.detraction2', { detractionAmount: amount(this.detractionAmount()!, 'S/ ') }));
      }
      if (this.perceptionAmount() !== null) {
        details.push(tx('sales.perception', { perceptionAmount: amount(this.perceptionAmount()!, 'S/ ') }));
      }
      if (this.withWithholding()) {
        details.push(tx('sales.igvWithholding2', { withholdingAmount: amount(this.withholdingAmount()) }));
      }
      if (this.isPrepayment()) {
        details.push(tx('sales.asPrepaymentInvoice'));
      }
      if (this.chosenPrepayments().length > 0) {
        const n = this.chosenPrepayments().length;
        details.push(tx('sales.deducting', { n: n, n2: n === 1 ? 'anticipo' : 'prepayments' }));
      }
    }
    return {
      title: tx('sales.issue2', { type: type }),
      message:
        tx('sales.willIssued', { type: type, atCredit: this.isInvoice() && this.atCredit() ? tx('sales.credit') : '', total: total }) +
        (details.length > 0 ? ` (${details.join(', ')})` : '') +
        (date !== this.today ? tx('sales.dated', { date: shortDate(date) }) : '') +
        tx('sales.willSentSunatDoWant'),
      accept: this.isNote()
        ? tx('sales.yesIssueNote')
        : this.isInvoice()
          ? tx('sales.yesIssueInvoice')
          : tx('sales.yesIssueReceipt'),
      cancel: tx('sales.review'),
    };
  }

  /** Limpia el formulario para otra venta del mismo tipo, serie y moneda. */
  protected newItem(): void {
    const series = this.form.controls.series.value;
    const currency = this.form.controls.currency.value;
    this.form.reset({
      series,
      currency,
      issueDate: this.today,
      paymentTerms: 'Cash',
      withCustomer: this.isInvoice(),
      typeCustomer: this.isInvoice() ? '6' : '1',
    });
    this.installments.clear();
    this.previousOperation = INTERNAL_SALE_OPERATION;
    this.availablePrepayments.set(null);
    this.items.clear();
    this.items.push(this.itemNew());
    this.query.set({ type: 'nada' });
    this.lastSale.set(null);
    this.lastSaleDocument = '';
    this.lastQuery = '';
    this.sent.set(false);
    this.errors.set([]);
    this.result.set(null);
    this.password = idempotencyNewPassword();
    this.loadSeries();
    this.focus(this.isInvoice() ? 'issue-customer-number' : 'item-desc-0');
  }

  /** Título y explicación del resultado (lo que se muestra arriba del detalle). */
  protected readonly message = computed(() => {
    const r = this.result();
    return r ? resultMessage(r) : null;
  });

  protected updateResult(document: DocumentDetail): void {
    this.result.set(document);
  }

  /** Las filas en blanco (por ejemplo, la que agregó Enter al final) no se envían. */
  private removeEmptyItems(): void {
    for (let i = this.items.length - 1; i >= 0 && this.items.length > 1; i--) {
      if (!this.itemWithData(i)) {
        this.items.removeAt(i);
      }
    }
  }

  private data(): IssuanceData {
    const v = this.form.getRawValue();
    const items = v.items as {
      code: string;
      description: string;
      quantity: string;
      price: string;
      discount: string;
      affectation: string;
    }[];
    return {
      documentType: this.type(),
      series: v.series,
      currency: v.currency,
      issueDate: v.issueDate === this.today ? null : v.issueDate,
      paymentTerms: this.isInvoice() ? v.paymentTerms : 'Cash',
      installments:
        this.isInvoice() && v.paymentTerms === 'Credit'
          ? v.installments.map((c) => ({
              amount: readNumber(c.amount) ?? 0,
              dueDate: c.dueDate,
            }))
          : null,
      // El cliente siempre va con sus datos: la API lo enlaza con el registrado o lo registra si es nuevo.
      customer: this.withCustomer()
        ? {
            documentType: this.customerDocumentType(),
            documentNumber: v.numberCustomer.replace(/\s/g, '').toUpperCase(),
            name: v.customerName.trim(),
            address: nullOText(v.customerAddress),
          }
        : null,
      items: items.map((i) => ({
        code: i.code,
        description: i.description.trim(),
        quantity: readNumber(i.quantity) ?? 0,
        unitPrice: readNumber(i.price) ?? 0,
        igvAffectationType: i.affectation,
        amountDiscount: readNumber(i.discount) ?? 0,
      })),
      idempotencyKey: this.password,
      ...this.operationData(),
      note:
        this.isNote() && this.noteSource()
          ? {
              publicIdModifiedDocument: this.noteSource()!.publicId,
              reasonCode: v.codeNoteReason,
              support: v.noteReason.trim(),
            }
          : null,
    };
  }

  /** Tipo de operación, tipo de cambio, detracción, percepción, retención y anticipos (solo factura). */
  private operationData(): Partial<IssuanceData> {
    const v = this.form.getRawValue();
    const exchangeRate = v.currency === 'PEN' ? null : readNumber(v.exchangeRate);
    if (!this.isInvoice()) {
      return { exchangeRate };
    }
    const prepayments = this.chosenPrepayments().map((a) => a.publicId);
    return {
      operationType: this.operation(),
      exchangeRate,
      detraction: this.withDetraction()
        ? {
            code: v.detractionCode,
            percentage: readNumber(v.detractionPercentage) ?? 0,
            account: nullOText(v.accountDetraction),
            paymentMethod: nullOText(v.detractionPaymentMethod),
          }
        : null,
      perception: this.withPerception() ? { code: v.perceptionCode } : null,
      igvWithholding: this.withWithholding(),
      isPrepayment: this.isPrepayment(),
      prepayments: prepayments.length > 0 ? prepayments : null,
    };
  }

  private loadNote(source: DocumentDetail, type: DocumentType): void {
    this.noteSource.set(source);
    this.type.set(type);
    this.form.controls.noteReason.setValidators([Validators.required, Validators.maxLength(500)]);
    this.form.controls.noteReason.updateValueAndValidity({ emitEvent: false });
    this.form.controls.codeNoteReason.setValidators(Validators.required);
    this.form.controls.codeNoteReason.updateValueAndValidity({ emitEvent: false });
    this.catalogsApi.get(type === '07' ? '09' : '10').subscribe({
      // Los motivos que anulan la venta completa (01, 02 y 06) también piden el permiso de anular.
      next: (catalog) =>
        this.noteReasons.set(
          type === '07' && !this.auth.hasPermission(PERMISSIONS.documentsVoid)
            ? catalog.items.filter((m) => !VOIDING_NC_REASONS.includes(m.code))
            : catalog.items,
        ),
      error: () => this.errors.set([tx('sales.weCouldNotLoadSunat')]),
    });
    this.form.patchValue({
      currency: source.currency,
      withCustomer: true,
      typeCustomer: source.customerDocumentType,
      numberCustomer: source.customerDocumentNumber,
      customerName: source.customerName,
      customerAddress: source.customerAddress ?? '',
    });
    this.items.clear();
    for (const item of source.items)
      this.items.push(
        this.fb.nonNullable.group(
          {
            code: [item.code ?? ''],
            description: [item.description, [Validators.required, Validators.maxLength(500)]],
            quantity: [formatNumber(item.quantity), zeroAGreater],
            price: [formatNumber(item.unitPrice), zeroAGreater],
            discount: [''],
            affectation: [item.igvAffectationType],
          },
          { validators: itemDiscount },
        ),
      );
    this.chooseSeries();
  }

  /**
   * Pone los errores de la API junto a su campo (cliente, ítems, serie) y el resto arriba del botón.
   * Los nombres de la API son como `items[2].precioUnitario` o `cliente.numeroDocumento`.
   */
  private showErrors(error: unknown): void {
    const byField = errorsByField(error);
    const general: string[] = [];
    for (const [field, message] of Object.entries(byField)) {
      const control = this.fieldControl(field);
      if (control) {
        control.setErrors({ ...(control.errors ?? {}), api: message });
        control.markAsTouched();
      } else {
        general.push(message);
      }
    }
    if (Object.keys(byField).length === 0) {
      const withoutConnection = error instanceof HttpErrorResponse && error.status === 0;
      general.push(
        withoutConnection
          ? tx('sales.weCouldNotReachServer')
          : errorMessage(error),
      );
    } else if (general.length === 0) {
      general.push(tx('sales.checkFieldsMarkedRed'));
    }
    this.errors.set(general);
  }

  private fieldControl(field: string): AbstractControl | null {
    const item = /^items\[(\d+)\]\.(\w+)$/.exec(field);
    if (item) {
      const group = this.items.at(Number(item[1]));
      const name = (
        {
          description: 'description',
          quantity: 'quantity',
          unitPrice: 'price',
          amountDiscount: 'discount',
        } as Record<string, string>
      )[item[2]];
      return group && name ? group.get(name) : null;
    }
    const map: Record<string, string> = {
      series: 'series',
      currency: 'currency',
      issueDate: 'issueDate',
      'customer.documentType': 'numberCustomer',
      'customer.documentNumber': 'numberCustomer',
      'customer.name': 'customerName',
      'customer.address': 'customerAddress',
      exchangeRate: 'exchangeRate',
      'detraction.code': 'detractionCode',
      'detraction.percentage': 'detractionPercentage',
      'detraction.account': 'accountDetraction',
      withholding: 'igvWithholding',
    };
    return map[field] ? this.form.get(map[field]) : null;
  }

  /** Si la serie del formulario no es del tipo elegido (o no hay ninguna), pone la primera activa. */
  private chooseSeries(): void {
    const first = this.typeSeries()[0]?.code ?? '';
    if (!this.typeSeries().some((s) => s.code === this.form.controls.series.value)) {
      // Sin evento: no hace falta volver a consultar las series que se acaban de cargar.
      this.form.controls.series.setValue(first, { emitEvent: false });
    }
    this.seriesChosen.set(this.form.controls.series.value);
  }

  /** Cuota de la factura al crédito. */
  private newInstallment(amount: number, dueDate: string) {
    return this.fb.nonNullable.group({
      code: [''],
      amount: [formatNumber(Math.round(amount * 100) / 100), zeroAGreater],
      dueDate: [dueDate],
    });
  }

  /** Fila nueva: cantidad y precio en 0.00 (si se queda así y sin descripción, no se envía). */
  private itemNew(affectation = '10') {
    return this.fb.nonNullable.group(
      {
        description: ['', [Validators.required, Validators.maxLength(500)]],
        quantity: ['0.00', zeroAGreater],
        price: ['0.00', zeroAGreater],
        /** Descuento en importe con IGV (lo que el cliente deja de pagar por la línea); vacío = sin descuento. */
        discount: [''],
        affectation: [affectation],
      },
      { validators: itemDiscount },
    );
  }
}
