import { tx } from '../i18n/tx';
/** Tipo de documento del cliente (catálogo SUNAT N.° 06). */
export interface DocumentType {
  code: string;
  name: string;
}

/** Tipos aceptados, en el orden en que se muestran. Los mismos de la API (ReglasCliente). */
export const DOCUMENT_TYPES: DocumentType[] = [
  { code: '6', name: 'RUC' },
  { code: '1', name: 'DNI' },
  { code: '4', get name() { return tx('common.foreignerIdCard'); } },
  { code: '7', name: 'Pasaporte' },
];

/** Nombre corto del tipo para tablas y etiquetas. */
export const SHORT_DOCUMENT_TYPE: Record<string, string> = {
  '6': 'RUC',
  '1': 'DNI',
  '4': 'CE',
  '7': 'Pasaporte',
};

export interface Customer {
  publicId: string;
  documentType: string;
  documentNumber: string;
  name: string;
  address: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
}

export interface CustomerData {
  documentType: string;
  documentNumber: string;
  name: string;
  address: string | null;
  email: string | null;
  phone: string | null;
}

/** Página de resultados de la API. */
export interface Page<T> {
  items: T[];
  total: number;
  pageNumber: number;
  size: number;
}

/** Resultado de buscar un documento al emitir: cliente registrado o datos de SUNAT / RENIEC. */
export interface DocumentQuery {
  source: 'Customer' | 'Sunat' | 'Reniec';
  publicId: string | null;
  documentType: string;
  documentNumber: string;
  name: string;
  address: string | null;
  email: string | null;
  /** Advertencia (RUC de baja o no habido, cliente desactivado). */
  notice: string | null;
}
