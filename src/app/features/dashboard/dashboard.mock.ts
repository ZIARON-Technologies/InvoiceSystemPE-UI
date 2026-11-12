/**
 * DATOS DE EJEMPLO del panel principal, para ver el diseño mientras no hay API de comprobantes
 * (Etapas 2 a 4). Se reemplazan por un servicio cuando la API exista.
 */
export type EstadoSunat = 'ok' | 'info' | 'warn' | 'err';

export interface ComprobanteResumen {
  tipo: 'F' | 'B';
  numero: string;
  cliente: string;
  documento: string;
  hora: string;
  importe: number;
  estado: EstadoSunat;
  estadoTexto: string;
}

export const KPIS_EJEMPLO = {
  ventasHoy: 4862.3,
  variacion: 12,
  emitidos: 148,
  facturas: 62,
  boletas: 86,
  pendientes: 3,
  rechazados: 1,
};

export const VENTAS_SEMANA_EJEMPLO = [
  { dia: 'L', total: 3720.5 },
  { dia: 'M', total: 4580.1 },
  { dia: 'X', total: 3412.0 },
  { dia: 'J', total: 5034.8 },
  { dia: 'V', total: 6210.4 },
  { dia: 'S', total: 6845.9 },
  { dia: 'D', total: 4862.3 },
];

export const ESTADOS_SUNAT_EJEMPLO = [
  { estado: 'ok' as EstadoSunat, texto: 'Aceptados', cantidad: 142 },
  { estado: 'info' as EstadoSunat, texto: 'Con observaciones', cantidad: 2 },
  { estado: 'warn' as EstadoSunat, texto: 'Pendientes', cantidad: 3 },
  { estado: 'err' as EstadoSunat, texto: 'Rechazados', cantidad: 1 },
];

export const ULTIMOS_COMPROBANTES_EJEMPLO: ComprobanteResumen[] = [
  {
    tipo: 'F',
    numero: 'F001-000128',
    cliente: 'Distribuidora Andina E.I.R.L.',
    documento: 'RUC 20512345671',
    hora: '10:42',
    importe: 1416,
    estado: 'ok',
    estadoTexto: 'Aceptado',
  },
  {
    tipo: 'B',
    numero: 'B001-004512',
    cliente: 'Clientes varios',
    documento: 'Sin documento',
    hora: '10:38',
    importe: 38.5,
    estado: 'ok',
    estadoTexto: 'Aceptado',
  },
  {
    tipo: 'B',
    numero: 'B001-004511',
    cliente: 'María Quispe Huamán',
    documento: 'DNI 45871236',
    hora: '10:35',
    importe: 112,
    estado: 'warn',
    estadoTexto: 'Pendiente',
  },
  {
    tipo: 'F',
    numero: 'F001-000127',
    cliente: 'Inversiones del Sur S.A.C.',
    documento: 'RUC 20498765432',
    hora: '10:21',
    importe: 3245.8,
    estado: 'info',
    estadoTexto: 'Con observaciones',
  },
  {
    tipo: 'B',
    numero: 'B001-004510',
    cliente: 'Clientes varios',
    documento: 'Sin documento',
    hora: '10:12',
    importe: 24,
    estado: 'err',
    estadoTexto: 'Rechazado',
  },
];
