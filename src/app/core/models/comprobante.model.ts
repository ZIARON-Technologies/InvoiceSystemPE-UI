/** Estado del comprobante en SUNAT (los mismos nombres que la API). */
export type EstadoComprobante =
  | 'Borrador'
  | 'Generado'
  | 'PendienteEnvio'
  | 'Enviado'
  | 'Aceptado'
  | 'AceptadoConObservaciones'
  | 'Rechazado'
  | 'ErrorEnvio'
  | 'Anulado';

/** Factura o boleta (catálogo SUNAT N.° 01). */
export type TipoComprobante = '01' | '03' | '07' | '08';

/**
 * Nombre de cada tipo en pantalla. Todo lo que emite el sistema es electrónico: "Factura electrónica" y
 * "Boleta de venta electrónica" son los nombres de SUNAT (Reglas de validación, hojas Factura2_0 y Boleta2_0);
 * la boleta se abrevia "Boleta electrónica", a pedido del usuario. Los mismos nombres usa la API (`ReglasSerie`).
 */
export const NOMBRE_TIPO_COMPROBANTE: Record<string, string> = {
  '01': 'Factura electrónica',
  '03': 'Boleta electrónica',
  '07': 'Nota de crédito electrónica',
  '08': 'Nota de débito electrónica',
  '09': 'Guía de remisión remitente electrónica',
  '31': 'Guía de remisión transportista electrónica',
};

/** Tipo de afectación al IGV (catálogo 07) que se ofrece al emitir. */
export const AFECTACIONES_IGV = [
  { codigo: '10', nombre: 'Gravado' },
  { codigo: '20', nombre: 'Exonerado' },
  { codigo: '30', nombre: 'Inafecto' },
] as const;

/** Monedas que acepta la API. */
export const MONEDAS = [
  { codigo: 'PEN', nombre: 'Soles', simbolo: 'S/' },
  { codigo: 'USD', nombre: 'Dólares', simbolo: 'US$' },
] as const;

export interface ComprobanteResumen {
  idPublico: string;
  tipoDocumento: string;
  serie: string;
  numero: number;
  serieNumero: string;
  fechaEmision: string;
  clienteTipoDocumento: string;
  clienteNumeroDocumento: string;
  clienteNombre: string;
  moneda: string;
  total: number;
  estado: EstadoComprobante;
  sunatMensaje: string | null;
  proximoIntento: string | null;
  /** Anulación pedida, notas que lo modifican y, en una nota, el comprobante que modifica. */
  situacion?: SituacionComprobante | null;
}

/** Lo que le pasó a un comprobante después de emitirlo (lo calcula la API). */
export interface SituacionComprobante {
  /** `EnProceso`: anulación pedida y sin respuesta final de SUNAT. `Rechazada`: SUNAT no la aceptó (se puede volver a pedir). */
  anulacion: 'EnProceso' | 'Rechazada' | null;
  /** Lote de esa anulación (RA-… o RC-…). */
  loteAnulacion: string | null;
  /** Mensaje de SUNAT del lote (el motivo, si la rechazó). */
  mensajeAnulacion: string | null;
  notasCredito: number;
  notasDebito: number;
  /** En una nota: el comprobante que modifica ("F001-00000001"). */
  documentoModificado: string | null;
}

/** Etiqueta corta de la situación, junto al estado en SUNAT. */
export interface EtiquetaSituacion {
  texto: string;
  clase: 'is-ok' | 'is-info' | 'is-warn' | 'is-err';
  /** Detalle al pasar el mouse (y para lectores de pantalla). */
  titulo: string;
}

/**
 * Etiquetas para el listado y el detalle: anulación en proceso o rechazada y notas que modifican el comprobante.
 * El estado "Anulado" no va aquí: ya es el estado en SUNAT.
 */
export function etiquetasSituacion(situacion?: SituacionComprobante | null): EtiquetaSituacion[] {
  if (!situacion) {
    return [];
  }
  const etiquetas: EtiquetaSituacion[] = [];
  if (situacion.anulacion === 'EnProceso') {
    etiquetas.push({
      texto: 'Anulación en proceso',
      clase: 'is-info',
      titulo: `${situacion.loteAnulacion ?? 'Anulación'}: esperando la respuesta de SUNAT.`,
    });
  } else if (situacion.anulacion === 'Rechazada') {
    etiquetas.push({
      texto: 'Anulación rechazada',
      clase: 'is-err',
      titulo: situacion.mensajeAnulacion ?? 'SUNAT no aceptó la anulación.',
    });
  }
  if (situacion.notasCredito > 0) {
    etiquetas.push({
      texto:
        situacion.notasCredito === 1
          ? 'Con nota de crédito'
          : `${situacion.notasCredito} notas de crédito`,
      clase: 'is-warn',
      titulo: 'Tiene notas de crédito emitidas. Ábrelo para verlas.',
    });
  }
  if (situacion.notasDebito > 0) {
    etiquetas.push({
      texto:
        situacion.notasDebito === 1
          ? 'Con nota de débito'
          : `${situacion.notasDebito} notas de débito`,
      clase: 'is-warn',
      titulo: 'Tiene notas de débito emitidas. Ábrelo para verlas.',
    });
  }
  return etiquetas;
}

/** Enlace temporal creado para compartir un comprobante aceptado. */
export interface EnlaceCompartidoComprobante {
  id: number;
  urlDocumento: string;
  urlWhatsApp: string;
  expiraEl: string;
}

/** Datos mínimos que se muestran públicamente con un enlace temporal válido. */
export interface ComprobanteCompartidoPublico {
  tipoComprobante: string;
  serieNumero: string;
  fechaEmision: string;
  moneda: string;
  total: number;
  expiraEl: string;
}

export interface ItemDetalle {
  orden: number;
  codigo: string | null;
  descripcion: string;
  unidadMedida: string;
  cantidad: number;
  valorUnitario: number;
  precioUnitario: number;
  tipoAfectacionIgv: string;
  descuento: number;
  valorVenta: number;
  igv: number;
  icbper: number;
  total: number;
  codigoProductoSunat: string | null;
  /** Precio unitario con IGV antes del descuento. */
  precioLista?: number;
  /** Descuento del ítem con IGV: lo que el cliente dejó de pagar por la línea. */
  descuentoConIgv?: number;
}

/** Qué se puede hacer con un comprobante emitido (lo decide la API con las reglas de SUNAT). */
export interface AccionesComprobante {
  puedeAnular: boolean;
  /** Por qué no se puede dar de baja (plazo vencido, notas vigentes…). */
  motivoNoAnular: string | null;
  /** Último día para pedir la baja (yyyy-MM-dd). */
  anularHasta: string | null;
  puedeEmitirNotaCredito: boolean;
  puedeEmitirNotaDebito: boolean;
  /** Por qué no admite notas (anulado con una nota de crédito total). */
  motivoNoNotas: string | null;
  /** Importe que aún puede cubrir una nota de crédito. */
  saldoNotaCredito: number;
}

export interface ComprobanteDetalle {
  /** Anulación pedida, notas que lo modifican y, en una nota, el comprobante que modifica. */
  situacion?: SituacionComprobante | null;
  /** Acciones permitidas; si falta (respuesta antigua), se ocultan. */
  acciones?: AccionesComprobante | null;
  idPublico: string;
  tipoDocumento: string;
  serie: string;
  numero: number;
  serieNumero: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  moneda: string;
  clienteTipoDocumento: string;
  clienteNumeroDocumento: string;
  clienteNombre: string;
  clienteDireccion: string | null;
  formaPago: FormaPago;
  cuotas: (Cuota & { numero: number })[];
  totalGravado: number;
  totalExonerado: number;
  totalInafecto: number;
  totalGratuito: number;
  totalDescuentos: number;
  porcentajeIgv: number;
  totalIgv: number;
  totalIcbper: number;
  total: number;
  montoEnLetras: string;
  estado: EstadoComprobante;
  hash: string | null;
  sunatCodigo: string | null;
  sunatMensaje: string | null;
  observacionesSunat: { codigo: string; mensaje: string }[];
  intentosEnvio: number;
  proximoIntento: string | null;
  tieneXml: boolean;
  tieneCdr: boolean;
  items: ItemDetalle[];
  /** Catálogo 51 (0101 venta interna, 0200/0201 exportación, 1001 detracción, 2001 percepción). */
  tipoOperacion?: string;
  tipoCambio?: number | null;
  totalExportacion?: number;
  /** La factura documenta un anticipo recibido. */
  esAnticipo?: boolean;
  /** Precio de venta antes de descontar los anticipos. */
  totalPrecioVenta?: number;
  totalAnticipos?: number;
  anticipos?: AnticipoDetalle[];
  detraccion?: DetraccionDetalle | null;
  percepcion?: PercepcionDetalle | null;
  retencion?: RetencionDetalle | null;
  /** Lo que el cliente paga al crédito: total menos detracción y retención. */
  netoPendiente?: number;
}

/** Anticipo descontado en una factura. */
export interface AnticipoDetalle {
  serieNumero: string;
  fechaPago: string;
  total: number;
}

/** Detracción (SPOT): el monto va en soles a la cuenta del Banco de la Nación. */
export interface DetraccionDetalle {
  codigo: string;
  porcentaje: number;
  monto: number;
  cuenta: string;
  medioPago: string;
}

/** Percepción del IGV (en soles). */
export interface PercepcionDetalle {
  codigo: string;
  porcentaje: number;
  base: number;
  monto: number;
  total: number;
}

/** Retención del IGV (3 %), en la moneda de la factura. */
export interface RetencionDetalle {
  porcentaje: number;
  base: number;
  monto: number;
}

/** Factura de anticipo aceptada que todavía se puede descontar (`GET api/comprobantes/anticipos`). */
export interface AnticipoDisponible {
  idPublico: string;
  serieNumero: string;
  fechaEmision: string;
  moneda: string;
  total: number;
  /** Valor de venta sin impuestos. */
  valorVenta: number;
}

/** Ítem de la última venta a un cliente. */
export interface ItemUltimaVenta {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  tipoAfectacionIgv: string;
}

/** Última factura o boleta emitida a un cliente, para repetir sus ítems. */
export interface UltimaVentaCliente {
  serieNumero: string;
  /** Fecha y hora de emisión en Perú. */
  fechaEmision: string;
  moneda: string;
  items: ItemUltimaVenta[];
}

/** Ítem que la empresa vende con frecuencia, con el precio de su última venta. */
export interface ItemFrecuente {
  descripcion: string;
  precioUnitario: number;
  tipoAfectacionIgv: string;
  veces: number;
}

/** Tipos de operación que admite la factura (catálogo 51). */
export const OPERACION_VENTA_INTERNA = '0101';
export const OPERACION_EXPORTACION_BIENES = '0200';
export const OPERACION_EXPORTACION_SERVICIOS = '0201';
export const OPERACION_DETRACCION = '1001';
export const OPERACION_PERCEPCION = '2001';

export const TIPOS_OPERACION_FACTURA = [
  { codigo: OPERACION_VENTA_INTERNA, nombre: 'Venta interna' },
  { codigo: OPERACION_DETRACCION, nombre: 'Sujeta a detracción' },
  { codigo: OPERACION_PERCEPCION, nombre: 'Sujeta a percepción' },
  { codigo: OPERACION_EXPORTACION_BIENES, nombre: 'Exportación de bienes' },
  { codigo: OPERACION_EXPORTACION_SERVICIOS, nombre: 'Exportación de servicios' },
];

/** Regímenes de percepción (catálogo 53) y su tasa. */
export const REGIMENES_PERCEPCION = [
  { codigo: '51', nombre: 'Venta interna (2 %)', tasa: 2 },
  { codigo: '52', nombre: 'Adquisición de combustible (1 %)', tasa: 1 },
  { codigo: '53', nombre: 'Agente de percepción, tasa especial (0,5 %)', tasa: 0.5 },
];

/** Tasa de la retención del IGV. */
export const TASA_RETENCION = 3;
/** La retención solo aplica a operaciones de más de S/ 700. */
export const MINIMO_RETENCION_SOLES = 700;

export function esExportacion(tipoOperacion: string | null | undefined): boolean {
  return (
    tipoOperacion === OPERACION_EXPORTACION_BIENES ||
    tipoOperacion === OPERACION_EXPORTACION_SERVICIOS
  );
}

/** Ítem tal como se envía al emitir. El precio unitario es con IGV. */
export interface DatosItem {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  tipoAfectacionIgv: string;
  /** Descuento del ítem en importe con IGV (lo que el cliente deja de pagar por la línea); 0 = sin descuento. */
  descuentoMonto?: number;
}

/** Cliente al emitir: uno registrado (idPublico) o los datos escritos. Null = boleta sin cliente. */
export interface DatosClienteComprobante {
  idPublico?: string;
  tipoDocumento?: string;
  numeroDocumento?: string;
  nombre?: string;
  direccion?: string | null;
}

/** Forma de pago de la factura (la boleta siempre es al contado). */
export type FormaPago = 'Contado' | 'Credito';

/** Cuota de una factura al crédito. */
export interface Cuota {
  monto: number;
  /** `YYYY-MM-DD`, posterior a la fecha de emisión. */
  fechaVencimiento: string;
}

/**
 * Días hacia atrás que puede tener la fecha de emisión: SUNAT recibe el comprobante hasta el tercer día
 * calendario siguiente a su emisión. Es el mismo valor de la API (`Emision:DiasAtrasoMaximo`), que lo valida.
 */
export const DIAS_ATRASO_MAXIMO = 3;

export interface DatosEmision {
  tipoDocumento: TipoComprobante;
  serie: string;
  moneda: string;
  /** `YYYY-MM-DD`; null = hoy. */
  fechaEmision: string | null;
  cliente: DatosClienteComprobante | null;
  items: DatosItem[];
  formaPago: FormaPago;
  cuotas: Cuota[] | null;
  claveIdempotencia: string;
  nota?: DatosNota | null;
  /** Catálogo 51; null = venta interna. Solo factura. */
  tipoOperacion?: string | null;
  /** Soles por unidad de la moneda (hasta 3 decimales), si la moneda no es PEN. */
  tipoCambio?: number | null;
  detraccion?: DatosDetraccion | null;
  percepcion?: { codigo: string } | null;
  retencionIgv?: boolean;
  esAnticipo?: boolean;
  /** `idPublico` de las facturas de anticipo que se descuentan. */
  anticipos?: string[] | null;
}

/** Detracción al emitir: bien o servicio (catálogo 54), porcentaje, cuenta y medio de pago (catálogo 59). */
export interface DatosDetraccion {
  codigo: string;
  porcentaje: number;
  /** Vacía: la cuenta de detracciones registrada en los datos de la empresa. */
  cuenta: string | null;
  medioPago: string | null;
}

/** Documento de origen y motivo SUNAT de una nota electrónica. */
export interface DatosNota {
  documentoModificadoIdPublico: string;
  motivoCodigo: string;
  sustento: string;
}

/** Motivo que se registra al solicitar una baja o anulación. */
export interface SolicitudAnulacion {
  motivo: string;
}

/** Resumen diario (RC) o comunicación de baja (RA) enviada a SUNAT. */
export interface LoteSunat {
  identificador: string;
  tipo: 'RA' | 'RC';
  fechaReferencia: string;
  fechaGeneracion: string;
  estado: 'Generado' | 'Enviado' | 'Aceptado' | 'Rechazado' | 'ErrorEnvio';
  ticket: string | null;
  sunatCodigo: string | null;
  sunatMensaje: string | null;
  /** Fecha y hora en que se pidió la anulación (hora de Perú). */
  fechaSolicitud?: string;
  /** Fecha y hora de la respuesta final de SUNAT (hora de Perú). */
  fechaRespuesta?: string | null;
  /** Comprobantes que anula o informa el lote. */
  comprobantes?: { tipoDocumento: string; serieNumero: string }[];
}

export interface FiltroComprobantes {
  tipoDocumento: string;
  estado: string;
  desde: string;
  hasta: string;
  buscar: string;
  /** Notas o anulación (`FILTRO_SITUACIONES`); vacío: todas. */
  situacion: string;
  pagina: number;
  tamano: number;
}

/** Cómo se muestra un estado: texto para el usuario y color del semáforo (.ui-status). */
export interface VistaEstado {
  texto: string;
  clase: 'is-ok' | 'is-info' | 'is-warn' | 'is-err';
}

/**
 * Semáforo del estado: verde aceptado, ámbar con observaciones o reintentando, rojo rechazado o error que
 * hay que corregir, azul en proceso.
 */
export function vistaEstado(
  estado: EstadoComprobante,
  proximoIntento?: string | null,
): VistaEstado {
  switch (estado) {
    case 'Aceptado':
      return { texto: 'Aceptado', clase: 'is-ok' };
    case 'AceptadoConObservaciones':
      return { texto: 'Aceptado con observaciones', clase: 'is-warn' };
    case 'Rechazado':
      return { texto: 'Rechazado', clase: 'is-err' };
    case 'ErrorEnvio':
      return proximoIntento
        ? { texto: 'Reintentando envío', clase: 'is-warn' }
        : { texto: 'Error de envío', clase: 'is-err' };
    case 'Anulado':
      return { texto: 'Anulado', clase: 'is-err' };
    default:
      return { texto: 'Enviando a SUNAT', clase: 'is-info' };
  }
}

/** Estados que se ofrecen en el filtro de la lista. */
export const FILTRO_ESTADOS: { codigo: EstadoComprobante; nombre: string }[] = [
  { codigo: 'Aceptado', nombre: 'Aceptados' },
  { codigo: 'AceptadoConObservaciones', nombre: 'Con observaciones' },
  { codigo: 'Rechazado', nombre: 'Rechazados' },
  { codigo: 'ErrorEnvio', nombre: 'Con error de envío' },
  { codigo: 'PendienteEnvio', nombre: 'Por enviar' },
  { codigo: 'Anulado', nombre: 'Anulados' },
];

/** Filtro por lo que pasó después de emitir: notas (solo facturas y boletas) o anulación. */
export const FILTRO_SITUACIONES: { codigo: string; nombre: string; soloOriginales: boolean }[] = [
  { codigo: 'ConNotaCredito', nombre: 'Con nota de crédito', soloOriginales: true },
  { codigo: 'ConNotaDebito', nombre: 'Con nota de débito', soloOriginales: true },
  { codigo: 'AnulacionEnProceso', nombre: 'Anulación en proceso', soloOriginales: false },
  { codigo: 'AnulacionRechazada', nombre: 'Anulación rechazada', soloOriginales: false },
];

/** Mensaje amigable sobre cómo terminó una emisión o un reenvío. */
export interface MensajeResultado {
  /** Frase corta para el título del resultado ("¡Factura emitida!"). */
  titulo: string;
  /** Explicación con el número y qué hacer, para el aviso emergente y el resultado. */
  texto: string;
  /** Tipo del aviso emergente. */
  aviso: 'ok' | 'info' | 'err';
}

/**
 * Qué decirle al usuario según el estado del comprobante: en lenguaje claro, con el número y el paso siguiente.
 * Factura, boleta y notas son femeninos, así que una sola redacción sirve para todos.
 */
export function mensajeResultado(c: {
  tipoDocumento: string;
  serieNumero: string;
  estado: EstadoComprobante;
  proximoIntento?: string | null;
}): MensajeResultado {
  const nombre = (NOMBRE_TIPO_COMPROBANTE[c.tipoDocumento] ?? 'Comprobante').toLowerCase();
  const tipo = nombre.charAt(0).toUpperCase() + nombre.slice(1);
  const doc = `${nombre} ${c.serieNumero}`;
  switch (c.estado) {
    case 'Aceptado':
      return {
        titulo: `¡${tipo} emitida!`,
        texto: `Tu ${doc} fue aceptada por SUNAT. Ya puedes entregársela a tu cliente.`,
        aviso: 'ok',
      };
    case 'AceptadoConObservaciones':
      return {
        titulo: `${tipo} emitida con observaciones`,
        texto: `Tu ${doc} fue aceptada por SUNAT y es válida. Revisa las observaciones para evitarlas la próxima vez.`,
        aviso: 'ok',
      };
    case 'Rechazado':
      return {
        titulo: `SUNAT rechazó la ${nombre}`,
        texto: `SUNAT rechazó la ${doc}. Revisa el motivo y emite una nueva con los datos corregidos.`,
        aviso: 'err',
      };
    case 'ErrorEnvio':
      return c.proximoIntento
        ? {
            titulo: `${tipo} guardada, enviando a SUNAT`,
            texto: `Tu ${doc} quedó guardada. SUNAT no respondió a tiempo: la enviaremos de nuevo automáticamente.`,
            aviso: 'info',
          }
        : {
            titulo: `${tipo} guardada, pero no se pudo enviar`,
            texto: `Tu ${doc} quedó guardada, pero no se pudo enviar a SUNAT. Revisa el motivo y usa «Reenviar a SUNAT».`,
            aviso: 'err',
          };
    default:
      return {
        titulo: `${tipo} guardada`,
        texto: `Tu ${doc} quedó guardada y se enviará a SUNAT en unos segundos.`,
        aviso: 'info',
      };
  }
}
