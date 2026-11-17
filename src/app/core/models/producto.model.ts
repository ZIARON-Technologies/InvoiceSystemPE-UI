import { Pagina } from './cliente.model';

export interface Producto {
  idPublico: string;
  codigo: string;
  descripcion: string;
  unidadMedida: string;
  precioUnitario: number;
  moneda: string;
  tipoAfectacionIgv: string;
  afectoIcbper: boolean;
  codigoProductoSunat: string | null;
  activo: boolean;
}

export interface DatosProducto {
  codigo: string;
  descripcion: string;
  unidadMedida: string;
  precioUnitario: number;
  moneda: string;
  tipoAfectacionIgv: string;
  afectoIcbper: boolean;
  codigoProductoSunat: string | null;
}

export type PaginaProductos = Pagina<Producto>;
