/** Registro de la actividad de la empresa (`GET api/seguridad/auditoria`). Sin IP ni identificadores internos. */
export interface RegistroAuditoria {
  fecha: string;
  accion: string;
  resultado: 'exito' | 'denegado' | 'fallido';
  entidad: string | null;
  usuarioCorreo: string | null;
  correlacion: string | null;
}

/** Página sin total: `haySiguiente` indica si hay más registros. */
export interface PaginaAuditoria<T> {
  items: T[];
  numeroPagina: number;
  tamano: number;
  haySiguiente: boolean;
}

/** Filtros de la actividad. Las fechas van en UTC (ISO 8601). */
export interface FiltrosAuditoria {
  accion?: string | null;
  resultado?: string | null;
  desde?: string | null;
  hasta?: string | null;
  numeroPagina: number;
  tamano: number;
}

/** Grupos de acciones para filtrar, en lenguaje claro. El valor es el inicio del código de acción. */
export const GRUPOS_ACCION: readonly { valor: string; texto: string }[] = [
  { valor: 'comprobante.', texto: 'Comprobantes' },
  { valor: 'guia-remision.', texto: 'Guías de remisión' },
  { valor: 'serie.', texto: 'Series' },
  { valor: 'empresa.', texto: 'Datos de la empresa' },
  { valor: 'seguridad.', texto: 'Usuarios y perfiles' },
  { valor: 'webhook.', texto: 'Integraciones' },
  { valor: 'acceso.denegado', texto: 'Accesos denegados' },
];

/** Texto claro de cada acción conocida; las demás se muestran con su código. */
export const TEXTO_ACCION: Readonly<Record<string, string>> = {
  'comprobante.emitido': 'Emitió un comprobante',
  'comprobante.anulacion-solicitada': 'Solicitó la anulación de un comprobante',
  'guia-remision.emitida': 'Emitió una guía de remisión',
  'serie.creada': 'Creó una serie',
  'serie.estado-cambiado': 'Activó o desactivó una serie',
  'empresa.registrada': 'Registró la empresa',
  'empresa.actualizada': 'Actualizó los datos de la empresa',
  'empresa.credenciales-sunat.guardadas': 'Guardó las credenciales de SUNAT',
  'webhook.creado': 'Creó un webhook',
  'webhook.actualizado': 'Modificó un webhook',
  'webhook.secreto-regenerado': 'Regeneró el secreto de un webhook',
  'webhook.eliminado': 'Eliminó un webhook',
  'acceso.denegado': 'Intentó una acción sin permiso',
  'seguridad.auditoria.consultar': 'Consultó la actividad de la empresa',
};
