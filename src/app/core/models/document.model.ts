import { tx } from '../i18n/tx';
/** Estado del comprobante en SUNAT (los mismos nombres que la API). */
export type DocumentStatus =
  | 'Draft'
  | 'Generated'
  | 'SubmissionPending'
  | 'Sent'
  | 'Accepted'
  | 'AcceptedWithObservations'
  | 'Rejected'
  | 'SubmissionError'
  | 'Voided';

/** Factura o boleta (catálogo SUNAT N.° 01). */
export type DocumentType = '01' | '03' | '07' | '08';

/**
 * Nombre de cada tipo en pantalla. Todo lo que emite el sistema es electrónico: "Factura electrónica" y
 * "Boleta de venta electrónica" son los nombres de SUNAT (Reglas de validación, hojas Factura2_0 y Boleta2_0);
 * la boleta se abrevia "Boleta electrónica", a pedido del usuario. Los mismos nombres usa la API (`ReglasSerie`).
 */
export const DOCUMENT_TYPE_NAME: Record<string, string> = {
  get '01'() { return tx('common.electronicInvoice'); },
  get '03'() { return tx('common.electronicReceipt'); },
  get '07'() { return tx('core.electronicCreditNote'); },
  get '08'() { return tx('core.electronicDebitNote'); },
  get '09'() { return tx('core.electronicSenderDespatchAdvice'); },
  get '31'() { return tx('core.electronicCarrierDespatchAdvice'); },
};

/** Tipo de afectación al IGV (catálogo 07) que se ofrece al emitir. */
export const IGV_AFFECTATIONS = [
  { code: '10', name: 'Gravado' },
  { code: '20', name: 'Exonerado' },
  { code: '30', name: 'Inafecto' },
] as const;

/** Monedas que acepta la API. */
export const CURRENCIES = [
  { code: 'PEN', get name() { return tx('core.soles'); }, symbol: 'S/' },
  { code: 'USD', get name() { return tx('core.dollars'); }, symbol: 'US$' },
] as const;

export interface DocumentSummary {
  publicId: string;
  documentType: string;
  series: string;
  number: number;
  seriesNumber: string;
  issueDate: string;
  customerDocumentType: string;
  customerDocumentNumber: string;
  customerName: string;
  currency: string;
  total: number;
  status: DocumentStatus;
  sunatMessage: string | null;
  nextAttemptAt: string | null;
  /** Anulación pedida, notas que lo modifican y, en una nota, el comprobante que modifica. */
  state?: DocumentState | null;
}

/** Lo que le pasó a un comprobante después de emitirlo (lo calcula la API). */
export interface DocumentState {
  /** `EnProceso`: anulación pedida y sin respuesta final de SUNAT. `Rechazada`: SUNAT no la aceptó (se puede volver a pedir). */
  voiding: 'InProcess' | 'Rejected' | null;
  /** Lote de esa anulación (RA-… o RC-…). */
  voidingBatch: string | null;
  /** Mensaje de SUNAT del lote (el motivo, si la rechazó). */
  voidingMessage: string | null;
  creditNotes: number;
  debitNotes: number;
  /** En una nota: el comprobante que modifica ("F001-00000001"). */
  modifiedDocument: string | null;
}

/** Etiqueta corta de la situación, junto al estado en SUNAT. */
export interface StatusLabel {
  text: string;
  class: 'is-ok' | 'is-info' | 'is-warn' | 'is-err';
  /** Detalle al pasar el mouse (y para lectores de pantalla). */
  title: string;
}

/**
 * Etiquetas para el listado y el detalle: anulación en proceso o rechazada y notas que modifican el comprobante.
 * El estado "Anulado" no va aquí: ya es el estado en SUNAT.
 */
export function statusLabels(state?: DocumentState | null): StatusLabel[] {
  if (!state) {
    return [];
  }
  const labels: StatusLabel[] = [];
  if (state.voiding === 'InProcess') {
    labels.push({
      text: tx('common.voidingProgress'),
      class: 'is-info',
      title: tx('core.waitingSunatResponse', { voidingBatch: state.voidingBatch ?? tx('core.voiding') }),
    });
  } else if (state.voiding === 'Rejected') {
    labels.push({
      text: tx('core.voidingRejected'),
      class: 'is-err',
      title: state.voidingMessage ?? tx('core.sunatDidNotAcceptVoiding'),
    });
  }
  if (state.creditNotes > 0) {
    labels.push({
      text:
        state.creditNotes === 1
          ? tx('common.creditNote')
          : tx('core.creditNotes', { creditNotes: state.creditNotes }),
      class: 'is-warn',
      title: tx('core.hasIssuedCreditNotesOpen'),
    });
  }
  if (state.debitNotes > 0) {
    labels.push({
      text:
        state.debitNotes === 1
          ? tx('common.debitNote')
          : tx('core.debitNotes', { debitNotes: state.debitNotes }),
      class: 'is-warn',
      title: tx('core.hasIssuedDebitNotesOpen'),
    });
  }
  return labels;
}

/** Enlace temporal creado para compartir un comprobante aceptado. */
export interface DocumentShareLinkDetail {
  id: number;
  documentUrl: string;
  urlWhatsApp: string;
  expiresAt: string;
}

/** Datos mínimos que se muestran públicamente con un enlace temporal válido. */
export interface PublicSharedDocument {
  documentType: string;
  seriesNumber: string;
  issueDate: string;
  currency: string;
  total: number;
  expiresAt: string;
}

export interface ItemDetail {
  order: number;
  code: string | null;
  description: string;
  unitOfMeasure: string;
  quantity: number;
  unitValue: number;
  unitPrice: number;
  igvAffectationType: string;
  discount: number;
  saleValue: number;
  igv: number;
  icbper: number;
  total: number;
  sunatProductCode: string | null;
  /** Precio unitario con IGV antes del descuento. */
  listPrice?: number;
  /** Descuento del ítem con IGV: lo que el cliente dejó de pagar por la línea. */
  discountWithIgv?: number;
}

/** Qué se puede hacer con un comprobante emitido (lo decide la API con las reglas de SUNAT). */
export interface DocumentActions {
  canVoid: boolean;
  /** Por qué no se puede dar de baja (plazo vencido, notas vigentes…). */
  notReasonVoid: string | null;
  /** Último día para pedir la baja (yyyy-MM-dd). */
  voidUntil: string | null;
  canIssueCreditNote: boolean;
  canIssueDebitNote: boolean;
  /** Por qué no admite notas (anulado con una nota de crédito total). */
  noteNotReason: string | null;
  /** Importe que aún puede cubrir una nota de crédito. */
  creditNoteBalance: number;
}

export interface DocumentDetail {
  /** Anulación pedida, notas que lo modifican y, en una nota, el comprobante que modifica. */
  state?: DocumentState | null;
  /** Acciones permitidas; si falta (respuesta antigua), se ocultan. */
  actions?: DocumentActions | null;
  publicId: string;
  documentType: string;
  series: string;
  number: number;
  seriesNumber: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  customerDocumentType: string;
  customerDocumentNumber: string;
  customerName: string;
  customerAddress: string | null;
  paymentTerms: PaymentTerms;
  installments: (Installment & { number: number })[];
  taxableTotal: number;
  exemptTotal: number;
  nontaxableTotal: number;
  freeTotal: number;
  discountsTotal: number;
  igvPercentage: number;
  totalIgv: number;
  totalIcbper: number;
  total: number;
  amountInWords: string;
  status: DocumentStatus;
  hash: string | null;
  sunatCode: string | null;
  sunatMessage: string | null;
  sunatObservations: { code: string; message: string }[];
  submissionAttempts: number;
  nextAttemptAt: string | null;
  hasXml: boolean;
  hasCdr: boolean;
  items: ItemDetail[];
  /** Catálogo 51 (0101 venta interna, 0200/0201 exportación, 1001 detracción, 2001 percepción). */
  operationType?: string;
  exchangeRate?: number | null;
  exportTotal?: number;
  /** La factura documenta un anticipo recibido. */
  isPrepayment?: boolean;
  /** Precio de venta antes de descontar los anticipos. */
  salePriceTotal?: number;
  prepaymentsTotal?: number;
  prepayments?: PrepaymentDetail[];
  detraction?: DetractionDetail | null;
  perception?: PerceptionDetail | null;
  withholding?: WithholdingDetail | null;
  /** Lo que el cliente paga al crédito: total menos detracción y retención. */
  pendingNet?: number;
}

/** Anticipo descontado en una factura. */
export interface PrepaymentDetail {
  seriesNumber: string;
  paymentDate: string;
  total: number;
}

/** Detracción (SPOT): el monto va en soles a la cuenta del Banco de la Nación. */
export interface DetractionDetail {
  code: string;
  percentage: number;
  amount: number;
  account: string;
  paymentMethod: string;
}

/** Percepción del IGV (en soles). */
export interface PerceptionDetail {
  code: string;
  percentage: number;
  base: number;
  amount: number;
  total: number;
}

/** Retención del IGV (3 %), en la moneda de la factura. */
export interface WithholdingDetail {
  percentage: number;
  base: number;
  amount: number;
}

/** Factura de anticipo aceptada que todavía se puede descontar (`GET api/documents/prepayments`). */
export interface AvailablePrepayment {
  publicId: string;
  seriesNumber: string;
  issueDate: string;
  currency: string;
  total: number;
  /** Valor de venta sin impuestos. */
  saleValue: number;
}

/** Ítem de la última venta a un cliente. */
export interface LastSaleItem {
  description: string;
  quantity: number;
  unitPrice: number;
  igvAffectationType: string;
}

/** Última factura o boleta emitida a un cliente, para repetir sus ítems. */
export interface CustomerLastSale {
  seriesNumber: string;
  /** Fecha y hora de emisión en Perú. */
  issueDate: string;
  currency: string;
  items: LastSaleItem[];
}

/** Ítem que la empresa vende con frecuencia, con el precio de su última venta. */
export interface FrequentItem {
  description: string;
  unitPrice: number;
  igvAffectationType: string;
  times: number;
}

/** Tipos de operación que admite la factura (catálogo 51). */
export const INTERNAL_SALE_OPERATION = '0101';
export const GOODS_EXPORT_OPERATION = '0200';
export const SERVICE_EXPORT_OPERATION = '0201';
export const DETRACTION_OPERATION = '1001';
export const PERCEPTION_OPERATION = '2001';

export const INVOICE_OPERATION_TYPES = [
  { code: INTERNAL_SALE_OPERATION, get name() { return tx('core.domesticSale'); } },
  { code: DETRACTION_OPERATION, get name() { return tx('core.subjectDetraction'); } },
  { code: PERCEPTION_OPERATION, get name() { return tx('core.subjectPerception'); } },
  { code: GOODS_EXPORT_OPERATION, get name() { return tx('core.exportGoods'); } },
  { code: SERVICE_EXPORT_OPERATION, get name() { return tx('core.exportServices'); } },
];

/** Regímenes de percepción (catálogo 53) y su tasa. */
export const PERCEPTION_REGIMES = [
  { code: '51', get name() { return tx('core.domesticSale2'); }, rate: 2 },
  { code: '52', get name() { return tx('core.fuelPurchase1'); }, rate: 1 },
  { code: '53', get name() { return tx('core.perceptionAgentSpecialRate0'); }, rate: 0.5 },
];

/** Tasa de la retención del IGV. */
export const WITHHOLDING_RATE = 3;
/** La retención solo aplica a operaciones de más de S/ 700. */
export const SOLE_WITHHOLDING_MIN = 700;

export function isExport(operationType: string | null | undefined): boolean {
  return (
    operationType === GOODS_EXPORT_OPERATION ||
    operationType === SERVICE_EXPORT_OPERATION
  );
}

/** Ítem tal como se envía al emitir. El precio unitario es con IGV. */
export interface ItemData {
  description: string;
  quantity: number;
  unitPrice: number;
  igvAffectationType: string;
  /** Descuento del ítem en importe con IGV (lo que el cliente deja de pagar por la línea); 0 = sin descuento. */
  amountDiscount?: number;
}

/** Cliente al emitir: uno registrado (idPublico) o los datos escritos. Null = boleta sin cliente. */
export interface DocumentCustomerData {
  publicId?: string;
  documentType?: string;
  documentNumber?: string;
  name?: string;
  address?: string | null;
}

/** Forma de pago de la factura (la boleta siempre es al contado). */
export type PaymentTerms = 'Cash' | 'Credit';

/** Cuota de una factura al crédito. */
export interface Installment {
  amount: number;
  /** `YYYY-MM-DD`, posterior a la fecha de emisión. */
  dueDate: string;
}

/**
 * Días hacia atrás que puede tener la fecha de emisión: SUNAT recibe el comprobante hasta el tercer día
 * calendario siguiente a su emisión. Es el mismo valor de la API (`Emision:DiasAtrasoMaximo`), que lo valida.
 */
export const MAX_DELAY_DAYS = 3;

export interface IssuanceData {
  documentType: DocumentType;
  series: string;
  currency: string;
  /** `YYYY-MM-DD`; null = hoy. */
  issueDate: string | null;
  customer: DocumentCustomerData | null;
  items: ItemData[];
  paymentTerms: PaymentTerms;
  installments: Installment[] | null;
  idempotencyKey: string;
  note?: NoteData | null;
  /** Catálogo 51; null = venta interna. Solo factura. */
  operationType?: string | null;
  /** Soles por unidad de la moneda (hasta 3 decimales), si la moneda no es PEN. */
  exchangeRate?: number | null;
  detraction?: DetractionData | null;
  perception?: { code: string } | null;
  igvWithholding?: boolean;
  isPrepayment?: boolean;
  /** `idPublico` de las facturas de anticipo que se descuentan. */
  prepayments?: string[] | null;
}

/** Detracción al emitir: bien o servicio (catálogo 54), porcentaje, cuenta y medio de pago (catálogo 59). */
export interface DetractionData {
  code: string;
  percentage: number;
  /** Vacía: la cuenta de detracciones registrada en los datos de la empresa. */
  account: string | null;
  paymentMethod: string | null;
}

/** Documento de origen y motivo SUNAT de una nota electrónica. */
export interface NoteData {
  publicIdModifiedDocument: string;
  reasonCode: string;
  support: string;
}

/** Motivo que se registra al solicitar una baja o anulación. */
export interface VoidingRequest {
  reason: string;
}

/** Resumen diario (RC) o comunicación de baja (RA) enviada a SUNAT. */
export interface SunatBatch {
  identifier: string;
  type: 'RA' | 'RC';
  referenceDate: string;
  generationDate: string;
  status: 'Generated' | 'Sent' | 'Accepted' | 'Rejected' | 'SubmissionError';
  ticket: string | null;
  sunatCode: string | null;
  sunatMessage: string | null;
  /** Fecha y hora en que se pidió la anulación (hora de Perú). */
  requestDate?: string;
  /** Fecha y hora de la respuesta final de SUNAT (hora de Perú). */
  responseDate?: string | null;
  /** Comprobantes que anula o informa el lote. */
  documents?: { documentType: string; seriesNumber: string }[];
}

export interface DocumentFilter {
  documentType: string;
  status: string;
  from: string;
  until: string;
  search: string;
  /** Notas o anulación (`FILTRO_SITUACIONES`); vacío: todas. */
  state: string;
  page: number;
  size: number;
}

/** Cómo se muestra un estado: texto para el usuario y color del semáforo (.ui-status). */
export interface StatusView {
  text: string;
  class: 'is-ok' | 'is-info' | 'is-warn' | 'is-err';
}

/**
 * Semáforo del estado: verde aceptado, ámbar con observaciones o reintentando, rojo rechazado o error que
 * hay que corregir, azul en proceso.
 */
export function statusView(
  status: DocumentStatus,
  nextAttemptAt?: string | null,
): StatusView {
  switch (status) {
    case 'Accepted':
      return { text: 'Accepted', class: 'is-ok' };
    case 'AcceptedWithObservations':
      return { text: tx('core.acceptedObservations2'), class: 'is-warn' };
    case 'Rejected':
      return { text: 'Rejected', class: 'is-err' };
    case 'SubmissionError':
      return nextAttemptAt
        ? { text: tx('core.retryingSubmission'), class: 'is-warn' }
        : { text: tx('core.submissionError2'), class: 'is-err' };
    case 'Voided':
      return { text: 'Voided', class: 'is-err' };
    default:
      return { text: tx('core.sendingSunat'), class: 'is-info' };
  }
}

/** Estados que se ofrecen en el filtro de la lista. */
export const STATUS_FILTER: { code: DocumentStatus; name: string }[] = [
  { code: 'Accepted', get name() { return tx('common.accepted'); } },
  { code: 'AcceptedWithObservations', get name() { return tx('core.observations'); } },
  { code: 'Rejected', get name() { return tx('common.rejected2'); } },
  { code: 'SubmissionError', get name() { return tx('core.submissionError'); } },
  { code: 'SubmissionPending', get name() { return tx('common.send'); } },
  { code: 'Voided', get name() { return tx('common.voided'); } },
];

/** Filtro por lo que pasó después de emitir: notas (solo facturas y boletas) o anulación. */
export const STATE_FILTER: { code: string; name: string; originalOnly: boolean }[] = [
  { code: 'WithCreditNote', get name() { return tx('common.creditNote'); }, originalOnly: true },
  { code: 'WithDebitNote', get name() { return tx('common.debitNote'); }, originalOnly: true },
  { code: 'VoidingInProcess', get name() { return tx('common.voidingProgress'); }, originalOnly: false },
  { code: 'RejectedVoiding', get name() { return tx('core.voidingRejected'); }, originalOnly: false },
];

/** Mensaje amigable sobre cómo terminó una emisión o un reenvío. */
export interface ResultMessage {
  /** Frase corta para el título del resultado ("¡Factura emitida!"). */
  title: string;
  /** Explicación con el número y qué hacer, para el aviso emergente y el resultado. */
  text: string;
  /** Tipo del aviso emergente. */
  notice: 'ok' | 'info' | 'err';
}

/**
 * Qué decirle al usuario según el estado del comprobante: en lenguaje claro, con el número y el paso siguiente.
 * Factura, boleta y notas son femeninos, así que una sola redacción sirve para todos.
 */
export function resultMessage(c: {
  documentType: string;
  seriesNumber: string;
  status: DocumentStatus;
  nextAttemptAt?: string | null;
}): ResultMessage {
  const name = (DOCUMENT_TYPE_NAME[c.documentType] ?? tx('common.document')).toLowerCase();
  const type = name.charAt(0).toUpperCase() + name.slice(1);
  const doc = `${name} ${c.seriesNumber}`;
  switch (c.status) {
    case 'Accepted':
      return {
        title: tx('core.issued2', { type: type }),
        text: tx('core.wasAcceptedSunatCanNow', { doc: doc }),
        notice: 'ok',
      };
    case 'AcceptedWithObservations':
      return {
        title: tx('core.issuedObservations', { type: type }),
        text: tx('core.wasAcceptedSunatValidCheck', { doc: doc }),
        notice: 'ok',
      };
    case 'Rejected':
      return {
        title: tx('core.sunatRejected', { name: name }),
        text: tx('core.sunatRejectedCheckReasonIssue', { doc: doc }),
        notice: 'err',
      };
    case 'SubmissionError':
      return c.nextAttemptAt
        ? {
            title: tx('core.savedSendingSunat', { type: type }),
            text: tx('core.wasSavedSunatDidNot', { doc: doc }),
            notice: 'info',
          }
        : {
            title: tx('core.savedButCouldNotSent', { type: type }),
            text: tx('core.wasSavedButCouldNot', { doc: doc }),
            notice: 'err',
          };
    default:
      return {
        title: tx('core.saved', { type: type }),
        text: tx('core.wasSavedWillSentSunat', { doc: doc }),
        notice: 'info',
      };
  }
}
