import { VistaEstado } from './comprobante.model';

/**
 * Guía de Remisión Electrónica (GRE). Contrato: `InvoiceSystemPE-API/docs/ETAPA-8-GRE-INTEGRACION.md`.
 * La API serializa los enums por nombre.
 */
export type TipoGuiaRemision = 'Remitente' | 'Transportista';

export type EstadoGuiaRemision =
  | 'Borrador'
  | 'PendienteEnvio'
  | 'Enviada'
  | 'Aceptada'
  | 'AceptadaConObservaciones'
  | 'Rechazada'
  | 'ErrorEnvio'
  | 'Anulada';

/** Código del catálogo 01 de cada tipo (el de sus series: 09 → T###, 31 → V###). */
export const CODIGO_TIPO_GUIA: Record<TipoGuiaRemision, '09' | '31'> = {
  Remitente: '09',
  Transportista: '31',
};

/** Primera letra de la serie de cada tipo. */
export const LETRA_SERIE_GUIA: Record<TipoGuiaRemision, 'T' | 'V'> = {
  Remitente: 'T',
  Transportista: 'V',
};

/** Modalidad 01 (catálogo 18): un transportista con RUC hace el traslado. */
export const TRANSPORTE_PUBLICO = '01';
/** Modalidad 02 (catálogo 18): vehículo y conductor propios. */
export const TRANSPORTE_PRIVADO = '02';

/** Unidades del peso bruto que acepta la API (`ReglasGuiaRemision.UnidadesPeso`). */
export const UNIDADES_PESO = [
  { codigo: 'KGM', nombre: 'Kilogramos' },
  { codigo: 'TNE', nombre: 'Toneladas' },
] as const;

/**
 * Unidades más usadas para los bienes (UN/ECE Rec. 20, la que pide SUNAT). La lista es una ayuda: el código se
 * envía tal cual.
 */
export const UNIDADES_BIEN = [
  { codigo: 'NIU', nombre: 'Unidades' },
  { codigo: 'BX', nombre: 'Cajas' },
  { codigo: 'PK', nombre: 'Paquetes' },
  { codigo: 'KGM', nombre: 'Kilogramos' },
  { codigo: 'TNE', nombre: 'Toneladas' },
  { codigo: 'LTR', nombre: 'Litros' },
  { codigo: 'MTR', nombre: 'Metros' },
  { codigo: 'BG', nombre: 'Bolsas' },
  { codigo: 'SA', nombre: 'Sacos' },
] as const;

export interface ItemGuiaRemision {
  codigo: string | null;
  descripcion: string;
  unidadMedida: string;
  cantidad: number;
}

/** Persona o empresa de la guía: destinatario, proveedor, comprador, remitente o quien paga el flete. */
export interface ParteGuiaRemision {
  /** Catálogo 06: 6 RUC, 1 DNI, 4 carné de extranjería, 7 pasaporte. */
  tipoDocumento: string;
  numeroDocumento: string;
  nombre: string;
}

/** Punto de partida o de llegada. */
export interface PuntoGuiaRemision {
  ubigeo: string;
  direccion: string;
  /** Código del establecimiento anexo en SUNAT (0000 = domicilio fiscal); solo con el motivo 04. */
  codigoEstablecimiento: string | null;
}

export interface TransportistaGuiaRemision {
  ruc: string;
  razonSocial: string;
  /** Registro (autorización) del MTC, opcional. */
  registroMtc: string | null;
}

export interface ConductorGuiaRemision {
  /** 1 DNI, 4 carné de extranjería o 7 pasaporte. */
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  licencia: string;
}

/** Documento que sustenta el traslado (catálogo 61): factura, boleta, guía remitente… */
export interface DocumentoRelacionadoGuia {
  tipoDocumento: string;
  /** Serie y número (`F001-123`) o el número del documento. */
  numero: string;
  /** RUC de quien lo emitió: obligatorio para comprobantes y guías. */
  rucEmisor: string | null;
}

/** Quién paga el flete en la guía transportista. */
export type PagadorFlete = 'Remitente' | 'Tercero';

/** Datos para crear una guía (`DatosGuiaRemision` de la API). Los grupos que no aplican van en null. */
export interface DatosGuiaRemision {
  tipo: TipoGuiaRemision;
  serie: string;
  /** Fecha de inicio del traslado (`yyyy-MM-dd`). */
  fechaInicioTraslado: string;
  motivoTraslado: string | null;
  /** Solo con el motivo 13 (otros). */
  descripcionMotivo: string | null;
  modalidadTransporte: string | null;
  /** Traslado en vehículo de categoría M1 o L (auto o moto): no se piden vehículo, conductor ni transportista. */
  vehiculoM1L: boolean;
  observaciones: string | null;
  /** Con los motivos 02, 04, 07 y 18 el destinatario es la empresa y va en null. */
  destinatario: ParteGuiaRemision | null;
  proveedor: ParteGuiaRemision | null;
  comprador: ParteGuiaRemision | null;
  remitente: ParteGuiaRemision | null;
  pagadorFlete: PagadorFlete | null;
  pagador: ParteGuiaRemision | null;
  partida: PuntoGuiaRemision;
  llegada: PuntoGuiaRemision;
  transportista: TransportistaGuiaRemision | null;
  /** Registro MTC de la empresa de transporte (guía transportista). */
  registroMtc: string | null;
  vehiculoPlaca: string | null;
  conductor: ConductorGuiaRemision | null;
  documentos: DocumentoRelacionadoGuia[];
  items: ItemGuiaRemision[];
  /** Una por intento: si se corta la conexión y se vuelve a pulsar, la API no crea otra guía. */
  claveIdempotencia: string;
  pesoBruto: number;
  unidadPeso: string;
}

export interface GuiaRemisionResumen {
  idPublico: string;
  tipo: TipoGuiaRemision;
  serie: string;
  numero: number;
  fechaInicioTraslado: string;
  destinatarioNombre: string;
  estado: EstadoGuiaRemision;
  sunatMensaje: string | null;
}

export interface GuiaRemisionDetalle extends Omit<
  DatosGuiaRemision,
  'claveIdempotencia' | 'registroMtc'
> {
  idPublico: string;
  numero: number;
  fechaEmision: string;
  estado: EstadoGuiaRemision;
  sunatCodigo: string | null;
  sunatMensaje: string | null;
  fechaEnvio: string | null;
  tieneXml: boolean;
  tieneCdr: boolean;
  /** Enlace de consulta que devuelve SUNAT en la constancia (va en el QR del PDF). */
  enlaceQr: string | null;
}

export interface FiltroGuias {
  tipo: TipoGuiaRemision | '';
  estado: EstadoGuiaRemision | '';
  desde: string;
  hasta: string;
  buscar: string;
  pagina: number;
  tamano: number;
}

/** Motivo 02: compra. */
export const MOTIVO_COMPRA = '02';
/** Motivo 03: venta con entrega a terceros. */
export const MOTIVO_ENTREGA_TERCEROS = '03';
/** Motivo 04: traslado entre establecimientos de la misma empresa. */
export const MOTIVO_ENTRE_ESTABLECIMIENTOS = '04';
/** Motivo 07: recojo de bienes transformados. */
export const MOTIVO_RECOJO_TRANSFORMADOS = '07';
/** Motivo 13: otros (se describe). */
export const MOTIVO_OTROS = '13';
/** Motivo 18: traslado del emisor itinerante. */
export const MOTIVO_ITINERANTE = '18';

/** Importación, exportación y mercancía extranjera: exigen DAM y no están disponibles (`ReglasGuiaRemision`). */
export const MOTIVOS_NO_DISPONIBLES = ['08', '09', '19'];

/** Documentos relacionados que admite cada tipo de guía (catálogo 61, sin DAM ni DS). */
export const DOCUMENTOS_RELACIONADOS: Record<TipoGuiaRemision, string[]> = {
  Remitente: [
    '01',
    '03',
    '04',
    '09',
    '12',
    '48',
    '49',
    '71',
    '72',
    '73',
    '74',
    '75',
    '76',
    '77',
    '78',
    '80',
    '81',
  ],
  Transportista: [
    '01',
    '03',
    '04',
    '09',
    '12',
    '31',
    '48',
    '65',
    '66',
    '67',
    '68',
    '69',
    '80',
    '82',
  ],
};

/** Documentos relacionados que piden el RUC de quien los emitió. */
export const DOCUMENTOS_CON_RUC = ['01', '03', '04', '09', '12', '31', '48'];

/** Máximo de documentos relacionados por guía. */
export const MAXIMO_DOCUMENTOS_GUIA = 10;

/** Documentos de identidad del conductor. */
export const DOCUMENTOS_CONDUCTOR = [
  { codigo: '1', nombre: 'DNI' },
  { codigo: '4', nombre: 'Carné de extranjería' },
  { codigo: '7', nombre: 'Pasaporte' },
];

const esRemitente = (tipo: TipoGuiaRemision) => tipo === 'Remitente';

/** Guía con vehículo y conductor: siempre la de transportista; la de remitente, con transporte privado (salvo M1 o L). */
export function requiereVehiculo(
  tipo: TipoGuiaRemision,
  modalidad: string | null,
  vehiculoM1L = false,
): boolean {
  return tipo === 'Transportista' || (modalidad === TRANSPORTE_PRIVADO && !vehiculoM1L);
}

/** Guía con datos del transportista: la de remitente con transporte público (salvo M1 o L). */
export function requiereTransportista(
  tipo: TipoGuiaRemision,
  modalidad: string | null,
  vehiculoM1L = false,
): boolean {
  return esRemitente(tipo) && modalidad === TRANSPORTE_PUBLICO && !vehiculoM1L;
}

/** Compra (02) y recojo de bienes transformados (07) piden al proveedor. */
export function requiereProveedor(tipo: TipoGuiaRemision, motivo: string | null): boolean {
  return esRemitente(tipo) && (motivo === MOTIVO_COMPRA || motivo === MOTIVO_RECOJO_TRANSFORMADOS);
}

/** Venta con entrega a terceros (03) pide al comprador. */
export function requiereComprador(tipo: TipoGuiaRemision, motivo: string | null): boolean {
  return esRemitente(tipo) && motivo === MOTIVO_ENTREGA_TERCEROS;
}

/** Con los motivos 02, 04, 07 y 18 el destinatario es la propia empresa: no se pide. */
export function destinatarioEsLaEmpresa(tipo: TipoGuiaRemision, motivo: string | null): boolean {
  return (
    esRemitente(tipo) &&
    [
      MOTIVO_COMPRA,
      MOTIVO_ENTRE_ESTABLECIMIENTOS,
      MOTIVO_RECOJO_TRANSFORMADOS,
      MOTIVO_ITINERANTE,
    ].includes(motivo ?? '')
  );
}

/** Traslado entre establecimientos (04): se piden los códigos de establecimiento de partida y llegada. */
export function requiereEstablecimientos(tipo: TipoGuiaRemision, motivo: string | null): boolean {
  return esRemitente(tipo) && motivo === MOTIVO_ENTRE_ESTABLECIMIENTOS;
}

/** Nombre del motivo para mostrar (los del catálogo 20 de SUNAT). */
export const NOMBRE_MOTIVO_TRASLADO: Record<string, string> = {
  '01': 'Venta',
  '02': 'Compra',
  '03': 'Venta con entrega a terceros',
  '04': 'Traslado entre establecimientos de la misma empresa',
  '05': 'Consignación',
  '06': 'Devolución',
  '07': 'Recojo de bienes transformados',
  '13': 'Otros',
  '14': 'Venta sujeta a confirmación del comprador',
  '17': 'Traslado de bienes para transformación',
  '18': 'Traslado emisor itinerante',
};

/** Número para mostrar: `T001-00000012`. */
export function numeroGuia(g: { serie: string; numero: number }): string {
  return `${g.serie}-${String(g.numero).padStart(8, '0')}`;
}

/** Semáforo de SUNAT de una guía (mismas clases que los comprobantes). */
export function vistaEstadoGuia(estado: EstadoGuiaRemision): VistaEstado {
  switch (estado) {
    case 'Aceptada':
      return { texto: 'Aceptada', clase: 'is-ok' };
    case 'AceptadaConObservaciones':
      return { texto: 'Aceptada con observaciones', clase: 'is-warn' };
    case 'Rechazada':
      return { texto: 'Rechazada', clase: 'is-err' };
    case 'ErrorEnvio':
      return { texto: 'Reintentando envío', clase: 'is-warn' };
    case 'Anulada':
      return { texto: 'Anulada', clase: 'is-err' };
    case 'Borrador':
      return { texto: 'Sin enviar', clase: 'is-warn' };
    default:
      return { texto: 'Esperando a SUNAT', clase: 'is-info' };
  }
}

/** Se puede (re)enviar: todavía no está aceptada ni anulada. */
export function puedeEnviarGuia(estado: EstadoGuiaRemision): boolean {
  return !['Aceptada', 'AceptadaConObservaciones', 'Anulada', 'Rechazada'].includes(estado);
}

/** Estados del filtro de la lista. */
export const FILTRO_ESTADOS_GUIA: { codigo: EstadoGuiaRemision; nombre: string }[] = [
  { codigo: 'Aceptada', nombre: 'Aceptadas' },
  { codigo: 'AceptadaConObservaciones', nombre: 'Con observaciones' },
  { codigo: 'Rechazada', nombre: 'Rechazadas' },
  { codigo: 'Enviada', nombre: 'Esperando a SUNAT' },
  { codigo: 'ErrorEnvio', nombre: 'Con error de envío' },
  { codigo: 'Borrador', nombre: 'Sin enviar' },
];
