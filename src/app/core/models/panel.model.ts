import { EstadoComprobante, SituacionComprobante } from './comprobante.model';

/** Datos reales del panel de la empresa activa. */
export interface PanelEmpresa {
  ventasHoy: number;
  ventasMes: number;
  emitidosHoy: number;
  pendientes: number;
  rechazados: number;
  ventasSemana: VentaDiariaPanel[];
  ultimosComprobantes: ComprobantePanel[];
  alertas: AlertaPanel[];
  /** Ventas netas en soles de ayer. */
  ventasAyer?: number;
  /** Ventas netas del mes en dólares (aparte de los soles). */
  ventasMesDolares?: number;
  /** Comprobantes aceptados del mes por tipo. */
  porTipo?: { tipoDocumento: string; nombre: string; cantidad: number; total: number }[];
  /** Comprobantes anulados en el mes. */
  anulados?: number;
}

export interface VentaDiariaPanel {
  fecha: string;
  total: number;
}
export interface ComprobantePanel {
  idPublico: string;
  tipoDocumento: string;
  serieNumero: string;
  fechaEmision: string;
  clienteNombre: string;
  clienteNumeroDocumento: string;
  moneda: string;
  total: number;
  estado: EstadoComprobante;
  /** "Factura electrónica", "Nota de crédito electrónica"… */
  tipoNombre?: string;
  situacion?: SituacionComprobante | null;
}
export interface AlertaPanel {
  tipo: 'error' | 'advertencia';
  titulo: string;
  mensaje: string;
  ruta: string;
  titleCode?: string | null;
  messageCode?: string | null;
}
export interface ResumenEmpresaPanel {
  idPublico: string;
  ruc: string;
  razonSocial: string;
  ventasMes: number;
  emitidos: number;
  pendientes: number;
  rechazados: number;
  certificadoVence: string | null;
  alertas: AlertaPanel[];
}
export interface ReporteVentas {
  desde: string;
  hasta: string;
  totalAceptado: number;
  emitidos: number;
  pendientes: number;
  rechazados: number;
  comprobantes: FilaReporteVentas[];
  /** Ventas netas en dólares del período. */
  totalDolares?: number;
  anulados?: number;
}
export interface FilaReporteVentas {
  fecha: string;
  tipoDocumento: string;
  serieNumero: string;
  cliente: string;
  documentoCliente: string;
  moneda: string;
  total: number;
  estado: EstadoComprobante;
  mensajeSunat: string;
  idPublico?: string;
  tipoNombre?: string;
  estadoNombre?: string;
  /** Importe que suma a las ventas: negativo en la nota de crédito; 0 si no fue aceptado. */
  importeNeto?: number;
  /** En una nota: el comprobante que modifica. */
  documentoModificado?: string | null;
}
