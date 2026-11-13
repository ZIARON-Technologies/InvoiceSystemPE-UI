/** Tipo de documento del cliente (catálogo SUNAT N.° 06). */
export interface TipoDocumento {
  codigo: string;
  nombre: string;
}

/** Tipos aceptados, en el orden en que se muestran. Los mismos de la API (ReglasCliente). */
export const TIPOS_DOCUMENTO: TipoDocumento[] = [
  { codigo: '6', nombre: 'RUC' },
  { codigo: '1', nombre: 'DNI' },
  { codigo: '4', nombre: 'Carné de extranjería' },
  { codigo: '7', nombre: 'Pasaporte' },
];

/** Nombre corto del tipo para tablas y etiquetas. */
export const TIPO_DOCUMENTO_CORTO: Record<string, string> = {
  '6': 'RUC',
  '1': 'DNI',
  '4': 'CE',
  '7': 'Pasaporte',
};

export interface Cliente {
  idPublico: string;
  tipoDocumento: string;
  numeroDocumento: string;
  nombre: string;
  direccion: string | null;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
}

export interface DatosCliente {
  tipoDocumento: string;
  numeroDocumento: string;
  nombre: string;
  direccion: string | null;
  correo: string | null;
  telefono: string | null;
}

/** Página de resultados de la API. */
export interface Pagina<T> {
  items: T[];
  total: number;
  numeroPagina: number;
  tamano: number;
}

/** Resultado de buscar un documento al emitir: cliente registrado o datos de SUNAT / RENIEC. */
export interface ConsultaDocumento {
  origen: 'Cliente' | 'Sunat' | 'Reniec';
  idPublico: string | null;
  tipoDocumento: string;
  numeroDocumento: string;
  nombre: string;
  direccion: string | null;
  correo: string | null;
  /** Advertencia (RUC de baja o no habido, cliente desactivado). */
  aviso: string | null;
}
