import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { startWith } from 'rxjs';

import { DOCUMENT_TYPES } from '../../../../core/models/customer.model';
import { DOCUMENT_TYPE_NAME } from '../../../../core/models/document.model';
import { Ubigeo } from '../../../../core/models/company.model';
import {
  DESPATCH_ADVICE_TYPE_CODE,
  DespatchAdviceDriver,
  DOCUMENTS_WITH_RUC,
  DRIVER_DOCUMENTS,
  RELATED_DOCUMENTS,
  DespatchAdviceData,
  DespatchAdviceDetail,
  LETTER_SERIES_DESPATCH_ADVICE,
  DESPATCH_ADVICE_DOCUMENT_MAX,
  OTHER_REASON,
  AVAILABLE_NOT_REASONS,
  FreightPayer,
  DespatchAdvicePart,
  DespatchAdvicePoint,
  PRIVATE_TRANSPORT,
  PUBLIC_TRANSPORT,
  DespatchAdviceType,
  GOODS_UNITS,
  WEIGHT_UNITS,
  companyIsRecipient,
  despatchAdviceNumber,
  requiresBuyer,
  requiresEstablishments,
  requiresProvider,
  requiresCarrier,
  requiresVehicle,
  despatchAdviceStatusView,
} from '../../../../core/models/despatch-advice.model';
import { completeNumber, Series } from '../../../../core/models/series.model';
import { CatalogsApi, SunatCatalogItem } from '../../../../core/services/api/catalogs.api';
import { CustomersApi } from '../../../../core/services/api/customers.api';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { DespatchAdvicesApi } from '../../../../core/services/api/despatch-advices.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { idempotencyNewPassword } from '../../../../core/utils/passwords';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday } from '../../../../core/utils/dates';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { formatNumber, readNumber, zeroAGreater } from '../../../../core/utils/numbers';
import { DatePickerComponent } from '../../../../shared/components/date-picker/date-picker.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { UbigeoSelectComponent } from '../../../../shared/components/ubigeo-select/ubigeo-select.component';
import { DespatchAdviceDetailComponent } from '../despatch-advice-detail/despatch-advice-detail.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Placa: 6 a 8 letras o números (el guion se quita). La misma regla que la API (`ReglasGuiaRemision`). */
const PLATE = /^[A-Z0-9]{6,8}$/;
/** Licencia de conducir: 9 a 10 letras o números. */
const LICENSE = /^[A-Z0-9]{9,10}$/;
/** Registro MTC: hasta 20 letras o números. */
const MTC = /^[A-Z0-9]{1,20}$/;
/** Serie y número de un comprobante o guía relacionada (`F001-123`). */
const SERIES_NUMBER = /^[A-Z0-9]{1,4}-\d{1,8}$/;
/** Documento distinto de RUC y DNI: hasta 15 letras, números o guiones. */
const GENERAL_DOCUMENT = /^[A-Za-z0-9-]{1,15}$/;

/** Partes de la guía que se identifican con documento y nombre. */
export type PartName = 'recipient' | 'provider' | 'buyer' | 'sender' | 'payer';

/** Texto de cada parte para títulos y mensajes. */
const PART_TEXT: Record<PartName, { title: string; de: string }> = {
  recipient: { get title() { return tx('sales.recipient'); }, get de() { return tx('sales.recipient2'); } },
  provider: { title: 'Proveedor', get de() { return tx('sales.supplier'); } },
  buyer: { title: 'Comprador', get de() { return tx('sales.buyer'); } },
  sender: { title: 'Sender', get de() { return tx('sales.sender3'); } },
  payer: { get title() { return tx('sales.whoPaysFreight'); }, get de() { return tx('sales.whoeverPaysFreight'); } },
};

/** Fila de un documento relacionado en el formulario. */
type FormDocumentGroup = FormGroup<{
  documentType: FormControl<string>;
  number: FormControl<string>;
  issuerRuc: FormControl<string>;
}>;

/** Resultado de emitir: la guía y, si no se pudo enviar, por qué. */
interface DespatchAdviceResult {
  despatchAdvice: DespatchAdviceDetail;
  submissionError: string | null;
}

/**
 * Emitir una guía de remisión electrónica (remitente o transportista) con todos los datos de la GRE 2.0: motivo,
 * partes según el motivo, establecimientos, transporte público o privado (o vehículo M1/L), conductor, documentos
 * relacionados y bienes. Se registra en la API y se envía a SUNAT en el mismo paso; si el envío falla, la guía queda
 * registrada y se puede enviar desde la lista. Contrato en `InvoiceSystemPE-API/docs/GUIAS-REMISION.md`.
 */
@Component({
  selector: 'app-new-despatch-advice',
  imports: [TxPipe, 
    ReactiveFormsModule,
    RouterLink,
    NgTemplateOutlet,
    IconComponent,
    DatePickerComponent,
    UbigeoSelectComponent,
    DespatchAdviceDetailComponent,
  ],
  templateUrl: './new-despatch-advice.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewDespatchAdviceComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(DespatchAdvicesApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly catalogs = inject(CatalogsApi);
  private readonly customers = inject(CustomersApi);
  private readonly companies = inject(CompaniesApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly today = peruToday();
  protected readonly company = this.auth.company;
  protected readonly documentTypes = DOCUMENT_TYPES;
  protected readonly driverDocuments = DRIVER_DOCUMENTS;
  protected readonly goodsUnits = GOODS_UNITS;
  protected readonly weightUnits = WEIGHT_UNITS;
  protected readonly publicValue = PUBLIC_TRANSPORT;
  protected readonly privateValue = PRIVATE_TRANSPORT;
  protected readonly documentMax = DESPATCH_ADVICE_DOCUMENT_MAX;
  protected readonly dateMessages = { dateMin: tx('sales.transportCannotStartBeforeToday') };

  protected readonly series = signal<Series[]>([]);
  protected readonly seriesLoading = signal(true);
  private readonly reasonCatalog = signal<SunatCatalogItem[]>([]);
  protected readonly modes = signal<SunatCatalogItem[]>([]);
  private readonly documentCatalog = signal<SunatCatalogItem[]>([]);
  protected readonly initialDepartureUbigeo = signal<Ubigeo | null>(null);
  protected readonly sent = signal(false);
  protected readonly issuing = signal(false);
  protected readonly searching = signal<PartName | 'carrier' | null>(null);
  protected readonly notices = signal<Partial<Record<PartName, string>>>({});
  protected readonly errorGeneral = signal<string | null>(null);
  protected readonly result = signal<DespatchAdviceResult | null>(null);

  /** Una por intento: si se corta la conexión y se vuelve a pulsar, la API devuelve la misma guía. */
  private password = idempotencyNewPassword();

  protected readonly form = this.fb.nonNullable.group({
    type: this.fb.nonNullable.control<DespatchAdviceType>('Sender'),
    series: ['', Validators.required],
    transferStartDate: [this.today, Validators.required],
    transferReason: ['01'],
    reasonDescription: [''],
    transportMode: [PUBLIC_TRANSPORT],
    lM1Vehicle: [false],
    observations: [''],
    recipient: this.newPart(),
    provider: this.newPart(),
    buyer: this.newPart(),
    sender: this.newPart(),
    freightPayer: this.fb.nonNullable.control<FreightPayer>('Sender'),
    payer: this.newPart(),
    departure: this.newPoint(),
    arrival: this.newPoint(),
    carrier: this.fb.nonNullable.group({ ruc: [''], legalName: [''], mtcRecord: [''] }),
    mtcRecord: [''],
    vehiclePlate: [''],
    driver: this.fb.nonNullable.group({
      documentType: ['1'],
      documentNumber: [''],
      names: [''],
      surnames: [''],
      license: [''],
    }),
    documents: this.fb.array<FormDocumentGroup>([]),
    grossWeight: ['', [Validators.required, zeroAGreater]],
    weightUnit: ['KGM', Validators.required],
    items: this.fb.array([this.itemNew()]),
  });

  protected readonly items = this.form.controls.items as FormArray;
  protected readonly documents = this.form.controls.documents as FormArray;
  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  protected readonly type = computed(() => this.value().type ?? 'Sender');
  protected readonly isSender = computed(() => this.type() === 'Sender');
  private readonly reason = computed(() =>
    this.isSender() ? (this.value().transferReason ?? null) : null,
  );
  private readonly m1l = computed(() => this.isSender() && !!this.value().lM1Vehicle);
  protected readonly withCarrier = computed(() =>
    requiresCarrier(this.type(), this.value().transportMode ?? null, this.m1l()),
  );
  protected readonly withVehicle = computed(() =>
    requiresVehicle(this.type(), this.value().transportMode ?? null, this.m1l()),
  );
  protected readonly withEstablishments = computed(() =>
    requiresEstablishments(this.type(), this.reason()),
  );
  protected readonly withReasonDescription = computed(() => this.reason() === OTHER_REASON);
  /** Partes que se piden según el tipo, el motivo y quién paga el flete (en el orden en que se muestran). */
  protected readonly parts = computed<PartName[]>(() => {
    const type = this.type();
    const reason = this.reason();
    const list: PartName[] = [];
    if (type === 'Carrier') {
      list.push('sender');
    }
    if (!companyIsRecipient(type, reason)) {
      list.push('recipient');
    }
    if (requiresProvider(type, reason)) {
      list.push('provider');
    }
    if (requiresBuyer(type, reason)) {
      list.push('buyer');
    }
    if (type === 'Carrier' && this.value().freightPayer === tx('common.thirdParty')) {
      list.push('payer');
    }
    return list;
  });
  protected readonly companyIsRecipient = computed(() =>
    companyIsRecipient(this.type(), this.reason()),
  );
  /** Motivos del catálogo 20 sin los que exigen DAM (importación, exportación, mercancía extranjera). */
  protected readonly reasons = computed(() =>
    this.reasonCatalog().filter((m) => !AVAILABLE_NOT_REASONS.includes(m.code)),
  );
  /** Documentos relacionados (catálogo 61) que admite el tipo de guía. */
  protected readonly relatedDocumentTypes = computed(() =>
    this.documentCatalog().filter((d) =>
      RELATED_DOCUMENTS[this.type()].includes(d.code),
    ),
  );
  protected readonly typeSeries = computed(() =>
    this.series().filter((s) => s.active && s.documentType === DESPATCH_ADVICE_TYPE_CODE[this.type()]),
  );
  protected readonly letterSeries = computed(() => LETTER_SERIES_DESPATCH_ADVICE[this.type()]);
  protected readonly typeName = computed(
    () => DOCUMENT_TYPE_NAME[DESPATCH_ADVICE_TYPE_CODE[this.type()]],
  );
  protected readonly next = computed(() => {
    const series = this.typeSeries().find((s) => s.code === this.value().series);
    return series ? completeNumber(series.code, series.numberNext).split('-')[1] : '';
  });

  constructor() {
    this.seriesApi.list().subscribe({
      next: (series) => {
        this.series.set(series);
        this.seriesLoading.set(false);
        this.chooseSeries();
      },
      error: () => this.seriesLoading.set(false),
    });
    this.catalogs.get('20').subscribe({ next: (c) => this.reasonCatalog.set(c.items) });
    this.catalogs.get('18').subscribe({ next: (c) => this.modes.set(c.items) });
    this.catalogs.get('61').subscribe({ next: (c) => this.documentCatalog.set(c.items) });
    // El punto de partida propone la dirección fiscal de la empresa (se puede cambiar).
    this.companies.getCurrent().subscribe({
      next: (e) => {
        if (!this.form.controls.departure.controls.address.value) {
          this.initialDepartureUbigeo.set({
            code: e.ubigeo,
            district: e.district,
            province: e.province,
            department: e.department,
          });
          this.form.controls.departure.patchValue({
            address: e.address,
            ubigeo: e.ubigeo,
            establishmentCode: '0000',
          });
        }
      },
    });
    this.form.controls.type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        this.chooseSeries(type);
        this.documents.clear();
      });
  }

  protected group(name: PartName): FormGroup {
    return this.form.controls[name];
  }

  protected partTitle(name: PartName): string {
    return PART_TEXT[name].title;
  }

  protected partNotice(name: PartName): string | null {
    return this.notices()[name] ?? null;
  }

  protected changeType(type: DespatchAdviceType): void {
    this.form.controls.type.setValue(type);
  }

  protected changeMode(code: string): void {
    this.form.controls.transportMode.setValue(code);
  }

  protected changePayer(payer: FreightPayer): void {
    this.form.controls.freightPayer.setValue(payer);
  }

  protected addItem(): void {
    this.items.push(this.itemNew());
    queueMicrotask(() =>
      document.getElementById(`despatch-advice-item-${this.items.length - 1}-descripcion`)?.focus(),
    );
  }

  protected removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
    }
  }

  protected addDocument(): void {
    if (this.documents.length >= DESPATCH_ADVICE_DOCUMENT_MAX) {
      return;
    }
    this.documents.push(this.newDocument());
    queueMicrotask(() =>
      document.getElementById(`despatch-advice-doc-${this.documents.length - 1}-numero`)?.focus(),
    );
  }

  protected removeDocument(index: number): void {
    this.documents.removeAt(index);
  }

  /** El documento relacionado pide el RUC de quien lo emitió (comprobantes y guías). */
  protected documentWithRuc(index: number): boolean {
    return DOCUMENTS_WITH_RUC.includes(this.documents.at(index).get('documentType')?.value);
  }

  protected format(control: string, index?: number): void {
    const c = index === undefined ? this.form.get(control) : this.items.at(index).get(control);
    if (c && readNumber(c.value) !== null) {
      c.setValue(formatNumber(c.value));
    }
  }

  /** Busca una parte por su documento (clientes de la empresa, luego SUNAT o RENIEC). */
  protected searchPart(name: PartName): void {
    const group = this.form.controls[name];
    const type = group.controls.documentType.value;
    const number = group.controls.documentNumber.value.trim();
    if (!['6', '1'].includes(type) || !/^\d{8}(\d{3})?$/.test(number) || this.searching()) {
      return;
    }
    this.searching.set(name);
    this.notices.update((a) => ({ ...a, [name]: undefined }));
    this.customers.query(type, number).subscribe({
      next: (d) => {
        this.searching.set(null);
        group.patchValue({ name: d.name });
        if (
          name === 'recipient' &&
          d.address &&
          !this.form.controls.arrival.controls.address.value
        ) {
          this.form.controls.arrival.patchValue({ address: d.address });
        }
        this.notices.update((a) => ({ ...a, [name]: d.notice ?? undefined }));
      },
      error: () => {
        this.searching.set(null);
        this.notices.update((a) => ({
          ...a,
          [name]: tx('sales.weCouldNotFindDocument'),
        }));
      },
    });
  }

  protected searchCarrier(): void {
    const group = this.form.controls.carrier;
    const ruc = group.controls.ruc.value.trim();
    if (!/^\d{11}$/.test(ruc) || this.searching()) {
      return;
    }
    this.searching.set('carrier');
    this.customers.query('6', ruc).subscribe({
      next: (d) => {
        this.searching.set(null);
        group.patchValue({ legalName: d.name });
      },
      error: () => this.searching.set(null),
    });
  }

  /**
   * Error de un campo: ruta del formulario (`destinatario.nombre`, `documentos.0.numero`) o, con índice, campo de un
   * bien.
   */
  protected error(field: string, index?: number): string | null {
    const path = index === undefined ? field : `items.${index}.${field}`;
    const control = this.form.get(path);
    if (!control) {
      return null;
    }
    if (control instanceof FormArray) {
      // La lista solo muestra el error que manda la API (por ejemplo, sin bienes); cada fila muestra los suyos.
      return typeof control.errors?.['api'] === 'string' ? control.errors['api'] : null;
    }
    const own = this.conditionalError(path);
    if (own && (control.touched || this.sent()) && !control.errors?.['api']) {
      return own;
    }
    return fieldError(control, this.sent(), {
      required: tx('common.fieldRequired'),
      pattern: path.endsWith('ubigeo') ? tx('sales.chooseDistrictFromList') : tx('sales.checkField'),
      zeroAGreater: tx('sales.mustGreaterThanZero'),
    });
  }

  /** Rutas con reglas que dependen del tipo, el motivo y el transporte (en el orden del formulario). */
  private conditionalPaths(): string[] {
    const paths: string[] = ['reasonDescription', 'observations', 'mtcRecord'];
    for (const part of this.parts()) {
      paths.push(`${part}.tipoDocumento`, `${part}.numeroDocumento`, `${part}.nombre`);
    }
    paths.push('departure.establishmentCode', 'arrival.establishmentCode');
    paths.push('carrier.ruc', 'carrier.legalName', 'carrier.mtcRecord');
    paths.push(
      'vehiclePlate',
      'driver.documentType',
      'driver.documentNumber',
      'driver.names',
      'driver.surnames',
      'driver.license',
    );
    this.documents.controls.forEach((_, i) =>
      paths.push(
        `documentos.${i}.tipoDocumento`,
        `documentos.${i}.numero`,
        `documentos.${i}.rucEmisor`,
      ),
    );
    return paths;
  }

  /** Reglas que dependen del tipo, el motivo y la modalidad (los mismos mensajes que la API). */
  private conditionalError(path: string): string | null {
    const value = (r: string) => String(this.form.get(r)?.value ?? '').trim();
    const [root, field] = path.split('.');
    if (path === 'reasonDescription') {
      const text = value(path);
      return this.withReasonDescription() && (!text || text.length > 100)
        ? tx('sales.describeReasonTransportUp100')
        : null;
    }
    if (path === 'observations') {
      return value(path).length > 250 ? tx('sales.observationsHaveUp250Characters') : null;
    }
    if (path === 'mtcRecord' || path === 'carrier.mtcRecord') {
      const mtc = value(path).toUpperCase();
      return mtc && !MTC.test(mtc) ? tx('sales.mtcRegistrationHasUp20') : null;
    }
    if (root in PART_TEXT && this.parts().includes(root as PartName)) {
      return this.partError(root as PartName, field);
    }
    if (field === 'establishmentCode' && this.withEstablishments()) {
      return /^\d{4}$/.test(value(path))
        ? null
        : tx('extra.enterSunatEstablishmentCode4');
    }
    if (root === 'carrier' && this.withCarrier()) {
      if (field === 'ruc' && !/^\d{11}$/.test(value(path))) {
        return tx('sales.enterCarrierRuc11Digits');
      }
      if (field === 'ruc' && value(path) === this.company()?.ruc) {
        return tx('sales.ifCompanyDoesTransportChoose');
      }
      if (field === 'legalName' && !value(path)) {
        return tx('sales.enterCarrierLegalName');
      }
    }
    if ((path === 'vehiclePlate' || root === 'driver') && this.withVehicle()) {
      return this.vehicleError(path, value(path));
    }
    if (root === 'documents') {
      return this.documentError(Number(field), path.split('.')[2]);
    }
    return null;
  }

  private partError(part: PartName, field: string): string | null {
    const group = this.form.controls[part].getRawValue();
    const de = PART_TEXT[part].de;
    const number = group.documentNumber.trim();
    if (field === 'documentType' && !group.documentType) {
      return tx('sales.chooseDocumentType', { de: de });
    }
    if (field === 'documentNumber') {
      if (group.documentType === '6' && !/^\d{11}$/.test(number)) {
        return tx('sales.rucHas11Digits', { de: de });
      }
      if (group.documentType === '1' && !/^\d{8}$/.test(number)) {
        return tx('sales.dniHas8Digits', { de: de });
      }
      if (!GENERAL_DOCUMENT.test(number)) {
        return tx('sales.enterDocumentUp15Letters', { de: de });
      }
      if (part === 'provider' && number === this.company()?.ruc) {
        return tx('sales.supplierCannotOwnCompany');
      }
    }
    if (field === 'name' && !group.name.trim()) {
      return tx('sales.enterNameLegalName', { de: de });
    }
    return null;
  }

  private vehicleError(path: string, value: string): string | null {
    const driver = this.form.controls.driver.getRawValue();
    switch (path) {
      case 'vehiclePlate':
        return PLATE.test(value.toUpperCase().replace(/[-\s]/g, ''))
          ? null
          : tx('sales.enterPlate68Letters');
      case 'driver.documentType':
        return value ? null : tx('sales.chooseDriverDocumentType');
      case 'driver.documentNumber':
        if (driver.documentType === '1') {
          return /^\d{8}$/.test(value) ? null : tx('sales.driverDniHas8Digits');
        }
        return GENERAL_DOCUMENT.test(value)
          ? null
          : tx('sales.enterDriverDocumentUp15');
      case 'driver.names':
        return value ? null : tx('sales.enterDriverNames');
      case 'driver.surnames':
        return value ? null : tx('sales.enterDriverSurnames');
      case 'driver.license':
        return LICENSE.test(value.toUpperCase())
          ? null
          : tx('sales.enterLicense910Letters');
      default:
        return null;
    }
  }

  private documentError(index: number, field: string): string | null {
    const document = this.documents.at(index)?.getRawValue() as
      { documentType: string; number: string; issuerRuc: string } | undefined;
    if (!document) {
      return null;
    }
    const withRuc = DOCUMENTS_WITH_RUC.includes(document.documentType);
    const number = document.number.trim().toUpperCase();
    if (field === 'documentType' && !document.documentType) {
      return tx('sales.chooseDocumentType2');
    }
    if (field === 'number') {
      if (withRuc ? !SERIES_NUMBER.test(number) : !number || number.length > 100) {
        return tx('sales.enterSeriesNumberExampleF001');
      }
      const repeated = this.documents.controls.some(
        (c, i) =>
          i < index &&
          c.get('documentType')?.value === document.documentType &&
          String(c.get('number')?.value ?? '')
            .trim()
            .toUpperCase() === number,
      );
      if (repeated) {
        return tx('sales.alreadyLinkedDocument');
      }
    }
    if (field === 'issuerRuc' && withRuc && !/^\d{11}$/.test(document.issuerRuc.trim())) {
      return tx('sales.enterRucIssuer11Digits');
    }
    return null;
  }

  private errorHas(): boolean {
    return (
      this.form.invalid || this.conditionalPaths().some((r) => this.conditionalError(r) !== null)
    );
  }

  protected async issue(): Promise<void> {
    this.sent.set(true);
    this.errorGeneral.set(null);
    if (this.issuing()) {
      return;
    }
    if (this.errorHas()) {
      this.form.markAllAsTouched();
      queueMicrotask(() =>
        (
          document.querySelector('app-new-despatch-advice .is-invalid') as HTMLElement | null
        )?.focus(),
      );
      return;
    }
    const data = this.data();
    const forItem = data.recipient?.name ?? this.company()?.legalName ?? tx('sales.company');
    if (
      !(await this.confirm.ask({
        title: tx('sales.issue', { typeName: this.typeName().toLowerCase() }),
        message:
          tx('sales.despatchAdviceWillIssued', { forItem: forItem, items: data.items.length }) +
          `${data.items.length === 1 ? 'bien' : 'bienes'} (${data.grossWeight} ${data.weightUnit}), ` +
          tx('sales.transportStarting', { join: data.transferStartDate.split('-').reverse().join('/') }) +
          tx('sales.willSentSunat'),
        accept: tx('sales.yesIssueDespatchAdvice'),
      }))
    ) {
      return;
    }
    this.issuing.set(true);
    this.api.create(data).subscribe({
      next: (despatchAdvice) => this.sendRegistered(despatchAdvice),
      error: (error: unknown) => {
        this.issuing.set(false);
        if (!applyErrorsApi(this.form, error)) {
          this.errorGeneral.set(errorMessage(error, tx('sales.weCouldNotRecordDespatch')));
        }
      },
    });
  }

  /** La guía ya está registrada (tiene número): se envía a SUNAT. */
  private sendRegistered(despatchAdvice: DespatchAdviceDetail): void {
    this.password = idempotencyNewPassword();
    this.api.send(despatchAdvice.publicId).subscribe({
      next: (current) => this.finish({ despatchAdvice: current, submissionError: null }),
      error: (error: unknown) =>
        this.finish({
          despatchAdvice,
          submissionError: errorMessage(error, tx('sales.weCouldNotSendSunat')),
        }),
    });
  }

  private finish(result: DespatchAdviceResult): void {
    this.issuing.set(false);
    this.result.set(result);
    const number = despatchAdviceNumber(result.despatchAdvice);
    if (result.submissionError) {
      this.toast.show(tx('sales.despatchAdviceRecordedButWas', { number: number }), 'err');
    } else {
      const currentView = despatchAdviceStatusView(result.despatchAdvice.status);
      this.toast.show(
        tx('sales.despatchAdvice4', { number: number, text: currentView.text.toLowerCase() }),
        currentView.class === 'is-ok' ? 'ok' : currentView.class === 'is-err' ? 'err' : 'info',
      );
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected updateResult(despatchAdvice: DespatchAdviceDetail): void {
    this.result.set({ despatchAdvice, submissionError: null });
  }

  /** Nueva guía: conserva tipo, serie, motivo, partida y transporte (suelen repetirse); limpia partes y bienes. */
  protected newItem(): void {
    this.result.set(null);
    this.sent.set(false);
    this.notices.set({});
    this.form.patchValue({ transferStartDate: this.today, grossWeight: '', observations: '' });
    for (const part of ['recipient', 'provider', 'buyer'] as PartName[]) {
      this.form.controls[part].patchValue({ documentNumber: '', name: '' });
    }
    this.form.controls.arrival.patchValue({ address: '', ubigeo: '', establishmentCode: '' });
    this.documents.clear();
    this.items.clear();
    this.items.push(this.itemNew());
    this.form.markAsUntouched();
    this.seriesApi.list().subscribe({ next: (series) => this.series.set(series) });
  }

  private data(): DespatchAdviceData {
    const v = this.form.getRawValue();
    const sender = v.type === 'Sender';
    const parts = this.parts();
    const part = (name: PartName): DespatchAdvicePart | null =>
      parts.includes(name)
        ? {
            documentType: v[name].documentType,
            documentNumber: v[name].documentNumber.trim(),
            name: v[name].name.trim(),
          }
        : null;
    const point = (p: typeof v.departure): DespatchAdvicePoint => ({
      ubigeo: p.ubigeo,
      address: p.address.trim(),
      establishmentCode: this.withEstablishments()
        ? nullOText(p.establishmentCode)
        : null,
    });
    const driver: DespatchAdviceDriver | null = this.withVehicle()
      ? {
          documentType: v.driver.documentType,
          documentNumber: v.driver.documentNumber.trim(),
          names: v.driver.names.trim(),
          surnames: v.driver.surnames.trim(),
          license: v.driver.license.trim().toUpperCase(),
        }
      : null;
    return {
      type: v.type,
      series: v.series,
      transferStartDate: v.transferStartDate,
      transferReason: sender ? v.transferReason : null,
      reasonDescription: this.withReasonDescription() ? nullOText(v.reasonDescription) : null,
      transportMode: sender ? v.transportMode : null,
      lM1Vehicle: this.m1l(),
      observations: nullOText(v.observations),
      recipient: part('recipient'),
      provider: part('provider'),
      buyer: part('buyer'),
      sender: part('sender'),
      freightPayer: sender ? null : v.freightPayer,
      payer: part('payer'),
      departure: point(v.departure),
      arrival: point(v.arrival),
      carrier: this.withCarrier()
        ? {
            ruc: v.carrier.ruc.trim(),
            legalName: v.carrier.legalName.trim(),
            mtcRecord: nullOText(v.carrier.mtcRecord)?.toUpperCase() ?? null,
          }
        : null,
      mtcRecord: sender ? null : (nullOText(v.mtcRecord)?.toUpperCase() ?? null),
      vehiclePlate: this.withVehicle()
        ? v.vehiclePlate.trim().toUpperCase().replace(/[-\s]/g, '')
        : null,
      driver,
      documents: (
        v.documents as { documentType: string; number: string; issuerRuc: string }[]
      ).map((d) => ({
        documentType: d.documentType,
        number: d.number.trim().toUpperCase(),
        issuerRuc: DOCUMENTS_WITH_RUC.includes(d.documentType) ? nullOText(d.issuerRuc) : null,
      })),
      items: v.items.map(
        (i: { code: string; description: string; unitOfMeasure: string; quantity: string }) => ({
          code: nullOText(i.code),
          description: i.description.trim(),
          unitOfMeasure: i.unitOfMeasure,
          quantity: readNumber(i.quantity) ?? 0,
        }),
      ),
      idempotencyKey: this.password,
      grossWeight: readNumber(v.grossWeight) ?? 0,
      weightUnit: v.weightUnit,
    };
  }

  /** Elige la primera serie activa del tipo (o deja vacío si no hay). */
  private chooseSeries(type = this.form.controls.type.value): void {
    const series = this.series().filter(
      (s) => s.active && s.documentType === DESPATCH_ADVICE_TYPE_CODE[type],
    );
    if (!series.some((s) => s.code === this.form.controls.series.value)) {
      this.form.controls.series.setValue(series[0]?.code ?? '');
    }
  }

  private newPart() {
    return this.fb.nonNullable.group({ documentType: ['6'], documentNumber: [''], name: [''] });
  }

  private newPoint() {
    return this.fb.nonNullable.group({
      ubigeo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      address: ['', [Validators.required, Validators.minLength(3)]],
      establishmentCode: [''],
    });
  }

  private newDocument(): FormDocumentGroup {
    return this.fb.nonNullable.group({
      documentType: [this.isSender() ? '01' : '09'],
      number: [''],
      issuerRuc: [this.isSender() ? (this.company()?.ruc ?? '') : ''],
    });
  }

  private itemNew() {
    return this.fb.nonNullable.group({
      code: [''],
      description: ['', Validators.required],
      unitOfMeasure: ['NIU', Validators.required],
      quantity: ['', [Validators.required, zeroAGreater]],
    });
  }
}
