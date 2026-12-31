import { DocumentStatus, DocumentState } from './document.model';

/** Datos reales del panel de la empresa activa. */
export interface CompanyPanel {
  todaySales: number;
  monthSales: number;
  todayIssued: number;
  pending: number;
  rejected: number;
  weekSales: PanelDailySale[];
  lastDocuments: PanelDocument[];
  alerts: PanelAlert[];
  /** Ventas netas en soles de ayer. */
  yesterdaySales?: number;
  /** Ventas netas del mes en dólares (aparte de los soles). */
  dollarsMonthSales?: number;
  /** Comprobantes aceptados del mes por tipo. */
  byType?: { documentType: string; name: string; quantity: number; total: number }[];
  /** Comprobantes anulados en el mes. */
  voided?: number;
}

export interface PanelDailySale {
  date: string;
  total: number;
}
export interface PanelDocument {
  publicId: string;
  documentType: string;
  seriesNumber: string;
  issueDate: string;
  customerName: string;
  customerDocumentNumber: string;
  currency: string;
  total: number;
  status: DocumentStatus;
  /** "Factura electrónica", "Nota de crédito electrónica"… */
  nameType?: string;
  state?: DocumentState | null;
}
export interface PanelAlert {
  type: 'error' | 'warning';
  title: string;
  message: string;
  path: string;
  titleCode?: string | null;
  messageCode?: string | null;
}
export interface CompanyPanelSummary {
  publicId: string;
  ruc: string;
  legalName: string;
  monthSales: number;
  issued: number;
  pending: number;
  rejected: number;
  certificateExpiresAt: string | null;
  alerts: PanelAlert[];
}
export interface SaleReport {
  from: string;
  until: string;
  acceptedTotal: number;
  issued: number;
  pending: number;
  rejected: number;
  documents: SaleReportRow[];
  /** Ventas netas en dólares del período. */
  dollarsTotal?: number;
  voided?: number;
}
export interface SaleReportRow {
  date: string;
  documentType: string;
  seriesNumber: string;
  customer: string;
  customerDocument: string;
  currency: string;
  total: number;
  status: DocumentStatus;
  sunatMessage: string;
  publicId?: string;
  nameType?: string;
  nameStatus?: string;
  /** Importe que suma a las ventas: negativo en la nota de crédito; 0 si no fue aceptado. */
  netAmount?: number;
  /** En una nota: el comprobante que modifica. */
  modifiedDocument?: string | null;
}
