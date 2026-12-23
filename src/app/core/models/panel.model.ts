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
  estado: string;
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
}
export interface FilaReporteVentas {
  fecha: string;
  tipoDocumento: string;
  serieNumero: string;
  cliente: string;
  documentoCliente: string;
  moneda: string;
  total: number;
  estado: string;
  mensajeSunat: string;
}
