import { StatusView } from './document.model';

import { tx } from '../i18n/tx';
/**
 * Guía de Remisión Electrónica (GRE). Contrato: `InvoiceSystemPE-API/docs/GUIAS-REMISION.md`.
 * La API serializa los enums por nombre.
 */
export type DespatchAdviceType = 'Sender' | 'Carrier';

export type DespatchAdviceStatus =
  | 'Draft'
  | 'SubmissionPending'
  | 'Sent'
  | 'Accepted'
  | 'AcceptedWithObservations'
  | 'Rejected'
  | 'SubmissionError'
  | 'Voided';

/** Código del catálogo 01 de cada tipo (el de sus series: 09 → T###, 31 → V###). */
export const DESPATCH_ADVICE_TYPE_CODE: Record<DespatchAdviceType, '09' | '31'> = {
  Sender: '09',
  Carrier: '31',
};

/** Primera letra de la serie de cada tipo. */
export const LETTER_SERIES_DESPATCH_ADVICE: Record<DespatchAdviceType, 'T' | 'V'> = {
  Sender: 'T',
  Carrier: 'V',
};

/** Modalidad 01 (catálogo 18): un transportista con RUC hace el traslado. */
export const PUBLIC_TRANSPORT = '01';
/** Modalidad 02 (catálogo 18): vehículo y conductor propios. */
export const PRIVATE_TRANSPORT = '02';

/** Unidades del peso bruto que acepta la API (`ReglasGuiaRemision.UnidadesPeso`). */
export const WEIGHT_UNITS = [
  { code: 'KGM', get name() { return tx('core.kilograms'); } },
  { code: 'TNE', get name() { return tx('core.tonnes'); } },
] as const;

/**
 * Unidades más usadas para los bienes (UN/ECE Rec. 20, la que pide SUNAT). La lista es una ayuda: el código se
 * envía tal cual.
 */
export const GOODS_UNITS = [
  { code: 'NIU', name: 'Unidades' },
  { code: 'BX', get name() { return tx('core.boxes'); } },
  { code: 'PK', get name() { return tx('core.packages'); } },
  { code: 'KGM', get name() { return tx('core.kilograms'); } },
  { code: 'TNE', get name() { return tx('core.tonnes'); } },
  { code: 'LTR', get name() { return tx('core.liters'); } },
  { code: 'MTR', get name() { return tx('core.meters'); } },
  { code: 'BG', get name() { return tx('core.bags'); } },
  { code: 'SA', get name() { return tx('core.sacks'); } },
] as const;

export interface DespatchAdviceItem {
  code: string | null;
  description: string;
  unitOfMeasure: string;
  quantity: number;
}

/** Persona o empresa de la guía: destinatario, proveedor, comprador, remitente o quien paga el flete. */
export interface DespatchAdvicePart {
  /** Catálogo 06: 6 RUC, 1 DNI, 4 carné de extranjería, 7 pasaporte. */
  documentType: string;
  documentNumber: string;
  name: string;
}

/** Punto de partida o de llegada. */
export interface DespatchAdvicePoint {
  ubigeo: string;
  address: string;
  /** Código del establecimiento anexo en SUNAT (0000 = domicilio fiscal); solo con el motivo 04. */
  establishmentCode: string | null;
}

export interface DespatchAdviceCarrier {
  ruc: string;
  legalName: string;
  /** Registro (autorización) del MTC, opcional. */
  mtcRecord: string | null;
}

export interface DespatchAdviceDriver {
  /** 1 DNI, 4 carné de extranjería o 7 pasaporte. */
  documentType: string;
  documentNumber: string;
  names: string;
  surnames: string;
  license: string;
}

/** Documento que sustenta el traslado (catálogo 61): factura, boleta, guía remitente… */
export interface DespatchAdviceRelatedDocumentInput {
  documentType: string;
  /** Serie y número (`F001-123`) o el número del documento. */
  number: string;
  /** RUC de quien lo emitió: obligatorio para comprobantes y guías. */
  issuerRuc: string | null;
}

/** Quién paga el flete en la guía transportista. */
export type FreightPayer = 'Sender' | 'ThirdParty';

/** Datos para crear una guía (`DatosGuiaRemision` de la API). Los grupos que no aplican van en null. */
export interface DespatchAdviceData {
  type: DespatchAdviceType;
  series: string;
  /** Fecha de inicio del traslado (`yyyy-MM-dd`). */
  transferStartDate: string;
  transferReason: string | null;
  /** Solo con el motivo 13 (otros). */
  reasonDescription: string | null;
  transportMode: string | null;
  /** Traslado en vehículo de categoría M1 o L (auto o moto): no se piden vehículo, conductor ni transportista. */
  lM1Vehicle: boolean;
  observations: string | null;
  /** Con los motivos 02, 04, 07 y 18 el destinatario es la empresa y va en null. */
  recipient: DespatchAdvicePart | null;
  provider: DespatchAdvicePart | null;
  buyer: DespatchAdvicePart | null;
  sender: DespatchAdvicePart | null;
  freightPayer: FreightPayer | null;
  payer: DespatchAdvicePart | null;
  departure: DespatchAdvicePoint;
  arrival: DespatchAdvicePoint;
  carrier: DespatchAdviceCarrier | null;
  /** Registro MTC de la empresa de transporte (guía transportista). */
  mtcRecord: string | null;
  vehiclePlate: string | null;
  driver: DespatchAdviceDriver | null;
  documents: DespatchAdviceRelatedDocumentInput[];
  items: DespatchAdviceItem[];
  /** Una por intento: si se corta la conexión y se vuelve a pulsar, la API no crea otra guía. */
  idempotencyKey: string;
  grossWeight: number;
  weightUnit: string;
}

export interface DespatchAdviceSummary {
  publicId: string;
  type: DespatchAdviceType;
  series: string;
  number: number;
  transferStartDate: string;
  recipientName: string;
  status: DespatchAdviceStatus;
  sunatMessage: string | null;
}

export interface DespatchAdviceDetail extends Omit<
  DespatchAdviceData,
  'idempotencyKey' | 'mtcRecord'
> {
  publicId: string;
  number: number;
  issueDate: string;
  status: DespatchAdviceStatus;
  sunatCode: string | null;
  sunatMessage: string | null;
  submissionDate: string | null;
  hasXml: boolean;
  hasCdr: boolean;
  /** Enlace de consulta que devuelve SUNAT en la constancia (va en el QR del PDF). */
  qrLink: string | null;
}

export interface DespatchAdviceFilter {
  type: DespatchAdviceType | '';
  status: DespatchAdviceStatus | '';
  from: string;
  until: string;
  search: string;
  page: number;
  size: number;
}

/** Motivo 02: compra. */
export const PURCHASE_REASON = '02';
/** Motivo 03: venta con entrega a terceros. */
export const THIRD_PARTY_DELIVERY_REASON = '03';
/** Motivo 04: traslado entre establecimientos de la misma empresa. */
export const REASON_BETWEEN_ESTABLISHMENTS = '04';
/** Motivo 07: recojo de bienes transformados. */
export const TRANSFORMED_PICKUP_REASON = '07';
/** Motivo 13: otros (se describe). */
export const OTHER_REASON = '13';
/** Motivo 18: traslado del emisor itinerante. */
export const ITINERANT_REASON = '18';

/** Importación, exportación y mercancía extranjera: exigen DAM y no están disponibles (`ReglasGuiaRemision`). */
export const AVAILABLE_NOT_REASONS = ['08', '09', '19'];

/** Documentos relacionados que admite cada tipo de guía (catálogo 61, sin DAM ni DS). */
export const RELATED_DOCUMENTS: Record<DespatchAdviceType, string[]> = {
  Sender: [
    '01',
    '03',
    '04',
    '09',
    '12',
    '48',
    '49',
    '71',
    '72',
    '73',
    '74',
    '75',
    '76',
    '77',
    '78',
    '80',
    '81',
  ],
  Carrier: [
    '01',
    '03',
    '04',
    '09',
    '12',
    '31',
    '48',
    '65',
    '66',
    '67',
    '68',
    '69',
    '80',
    '82',
  ],
};

/** Documentos relacionados que piden el RUC de quien los emitió. */
export const DOCUMENTS_WITH_RUC = ['01', '03', '04', '09', '12', '31', '48'];

/** Máximo de documentos relacionados por guía. */
export const DESPATCH_ADVICE_DOCUMENT_MAX = 10;

/** Documentos de identidad del conductor. */
export const DRIVER_DOCUMENTS = [
  { code: '1', name: 'DNI' },
  { code: '4', get name() { return tx('common.foreignerIdCard'); } },
  { code: '7', name: 'Pasaporte' },
];

const isSender = (type: DespatchAdviceType) => type === 'Sender';

/** Guía con vehículo y conductor: siempre la de transportista; la de remitente, con transporte privado (salvo M1 o L). */
export function requiresVehicle(
  type: DespatchAdviceType,
  mode: string | null,
  lM1Vehicle = false,
): boolean {
  return type === 'Carrier' || (mode === PRIVATE_TRANSPORT && !lM1Vehicle);
}

/** Guía con datos del transportista: la de remitente con transporte público (salvo M1 o L). */
export function requiresCarrier(
  type: DespatchAdviceType,
  mode: string | null,
  lM1Vehicle = false,
): boolean {
  return isSender(type) && mode === PUBLIC_TRANSPORT && !lM1Vehicle;
}

/** Compra (02) y recojo de bienes transformados (07) piden al proveedor. */
export function requiresProvider(type: DespatchAdviceType, reason: string | null): boolean {
  return isSender(type) && (reason === PURCHASE_REASON || reason === TRANSFORMED_PICKUP_REASON);
}

/** Venta con entrega a terceros (03) pide al comprador. */
export function requiresBuyer(type: DespatchAdviceType, reason: string | null): boolean {
  return isSender(type) && reason === THIRD_PARTY_DELIVERY_REASON;
}

/** Con los motivos 02, 04, 07 y 18 el destinatario es la propia empresa: no se pide. */
export function companyIsRecipient(type: DespatchAdviceType, reason: string | null): boolean {
  return (
    isSender(type) &&
    [
      PURCHASE_REASON,
      REASON_BETWEEN_ESTABLISHMENTS,
      TRANSFORMED_PICKUP_REASON,
      ITINERANT_REASON,
    ].includes(reason ?? '')
  );
}

/** Traslado entre establecimientos (04): se piden los códigos de establecimiento de partida y llegada. */
export function requiresEstablishments(type: DespatchAdviceType, reason: string | null): boolean {
  return isSender(type) && reason === REASON_BETWEEN_ESTABLISHMENTS;
}
/** Número para mostrar: `T001-00000012`. */
export function despatchAdviceNumber(g: { series: string; number: number }): string {
  return `${g.series}-${String(g.number).padStart(8, '0')}`;
}

/** Semáforo de SUNAT de una guía (mismas clases que los comprobantes). */
export function despatchAdviceStatusView(status: DespatchAdviceStatus): StatusView {
  switch (status) {
    case 'Accepted':
      return { text: 'Accepted', class: 'is-ok' };
    case 'AcceptedWithObservations':
      return { text: tx('core.acceptedObservations'), class: 'is-warn' };
    case 'Rejected':
      return { text: 'Rejected', class: 'is-err' };
    case 'SubmissionError':
      return { text: tx('core.retryingSubmission'), class: 'is-warn' };
    case 'Voided':
      return { text: 'Voided', class: 'is-err' };
    case 'Draft':
      return { text: tx('core.notSent'), class: 'is-warn' };
    default:
      return { text: tx('core.waitingSunat'), class: 'is-info' };
  }
}

/** Se puede (re)enviar: todavía no está aceptada ni anulada. */
export function canSendDespatchAdvice(status: DespatchAdviceStatus): boolean {
  return !['Accepted', 'AcceptedWithObservations', 'Voided', 'Rejected'].includes(status);
}

/** Estados del filtro de la lista. */
export const DESPATCH_ADVICE_STATUS_FILTER: { code: DespatchAdviceStatus; name: string }[] = [
  { code: 'Accepted', get name() { return tx('core.accepted'); } },
  { code: 'AcceptedWithObservations', get name() { return tx('core.observations'); } },
  { code: 'Rejected', get name() { return tx('common.rejected'); } },
  { code: 'Sent', get name() { return tx('core.waitingSunat'); } },
  { code: 'SubmissionError', get name() { return tx('core.submissionError'); } },
  { code: 'Draft', get name() { return tx('core.notSent'); } },
];
