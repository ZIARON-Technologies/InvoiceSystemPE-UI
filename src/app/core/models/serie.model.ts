export interface Serie {
  tipoDocumento: string;
  tipoDocumentoNombre: string;
  codigo: string;
  ultimoNumero: number;
  siguienteNumero: number;
  activo: boolean;
}

export interface DatosSerie {
  tipoDocumento: string;
  codigo: string;
  ultimoNumero: number;
}

export interface TipoSerie {
  codigo: string;
  nombre: string;
}

/**
 * Número completo como se muestra en pantalla: serie y correlativo de 8 dígitos (`F001-00000121`).
 * Es solo visual; la API y SUNAT usan el número sin ceros (`F001-121`).
 */
export function numeroCompleto(serie: string, numero: number): string {
  return `${serie}-${String(numero).padStart(8, '0')}`;
}
