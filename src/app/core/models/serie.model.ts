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
