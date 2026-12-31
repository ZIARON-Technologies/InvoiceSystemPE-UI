export interface Series {
  documentType: string;
  nameDocumentType: string;
  code: string;
  lastNumber: number;
  numberNext: number;
  active: boolean;
}

export interface DocumentSeriesData {
  documentType: string;
  code: string;
  lastNumber: number;
}

export interface TypeSeries {
  code: string;
  name: string;
}

/**
 * Número completo como se muestra en pantalla: serie y correlativo de 8 dígitos (`F001-00000121`).
 * Es solo visual; la API y SUNAT usan el número sin ceros (`F001-121`).
 */
export function completeNumber(series: string, number: number): string {
  return `${series}-${String(number).padStart(8, '0')}`;
}
