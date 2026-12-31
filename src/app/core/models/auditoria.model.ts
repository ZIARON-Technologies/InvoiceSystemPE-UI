/** Registro de la actividad de la empresa (`GET api/seguridad/auditoria`). Sin IP ni identificadores internos. */
export interface RegistroAuditoria {
  fecha: string;
  accion: string;
  resultado: 'exito' | 'denegado' | 'fallido';
  entidad: string | null;
  usuarioCorreo: string | null;
  correlacion: string | null;
  /** Identificador público del registro afectado (comprobante, cliente…). */
  entidadId?: string | null;
  /** Datos de la acción en JSON (serie y número, nombre, período…), sin datos sensibles. */
  detalle?: string | null;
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
  /** Solo la actividad de esta persona. */
  usuarioId?: string | null;
  numeroPagina: number;
  tamano: number;
}

/** Grupos de acciones para filtrar, en lenguaje claro. El valor es el inicio del código de acción. */
export const GRUPOS_ACCION: readonly { valor: string; texto: string }[] = [
  { valor: 'comprobante.', texto: 'Comprobantes' },
  { valor: 'guia-remision.', texto: 'Guías de remisión' },
  { valor: 'cliente.', texto: 'Clientes' },
  { valor: 'producto.', texto: 'Productos' },
  { valor: 'serie.', texto: 'Series' },
  { valor: 'reporte.', texto: 'Reportes exportados' },
  { valor: 'empresa.', texto: 'Datos de la empresa' },
  { valor: 'seguridad.usuario.', texto: 'Usuarios' },
  { valor: 'seguridad.perfil.', texto: 'Perfiles y permisos' },
  { valor: 'webhook.', texto: 'Integraciones' },
  { valor: 'acceso.denegado', texto: 'Accesos denegados' },
];

/** Texto claro de cada acción conocida; las demás se muestran con su código. */
export const TEXTO_ACCION: Readonly<Record<string, string>> = {
  'comprobante.emitido': 'Emitió',
  'comprobante.anulacion-solicitada': 'Solicitó la anulación de',
  'comprobante.reenviado': 'Reenvió a SUNAT',
  'comprobante.enviado-correo': 'Envió por correo',
  'comprobante.enlace-compartido-creado': 'Compartió por enlace',
  'comprobante.enlace-revocado': 'Revocó el enlace compartido de',
  'comprobante.descargado': 'Descargó',
  'guia-remision.emitida': 'Emitió una guía de remisión',
  'cliente.creado': 'Registró el cliente',
  'cliente.actualizado': 'Modificó el cliente',
  'cliente.estado-cambiado': 'Activó o desactivó el cliente',
  'producto.creado': 'Registró el producto',
  'producto.actualizado': 'Modificó el producto',
  'producto.estado-cambiado': 'Activó o desactivó el producto',
  'serie.creada': 'Creó una serie',
  'serie.estado-cambiado': 'Activó o desactivó una serie',
  'reporte.exportado': 'Exportó',
  'empresa.registrada': 'Registró la empresa',
  'empresa.actualizada': 'Actualizó los datos de la empresa',
  'empresa.logo-actualizado': 'Cambió el logo de la empresa',
  'empresa.desactivar': 'Desactivó la empresa',
  'empresa.usuario-salio': 'Se desligó de la empresa',
  'empresa.acceso-retirado': 'Quitó el acceso de un usuario',
  'empresa.acceso-restablecido': 'Restableció el acceso de un usuario',
  'empresa.credenciales-sunat.guardadas': 'Guardó el certificado digital y la clave SOL',
  'seguridad.usuario.agregado': 'Dio acceso a',
  'seguridad.usuario.acceso-actualizado': 'Cambió el acceso de',
  'seguridad.perfil.creado': 'Creó el perfil',
  'seguridad.perfil.actualizado': 'Modificó el perfil',
  'seguridad.perfil.eliminado': 'Eliminó el perfil',
  'webhook.creado': 'Creó un webhook',
  'webhook.actualizado': 'Modificó un webhook',
  'webhook.secreto-regenerado': 'Regeneró el secreto de un webhook',
  'webhook.eliminado': 'Eliminó un webhook',
  'acceso.denegado': 'Intentó una acción sin permiso',
  'seguridad.auditoria.consultar': 'Consultó la actividad de la empresa',
};

const TIPOS: Readonly<Record<string, string>> = {
  '01': 'la factura',
  '03': 'la boleta',
  '07': 'la nota de crédito',
  '08': 'la nota de débito',
  '09': 'la guía',
};

/**
 * De qué trata cada registro, a partir de sus datos: "la factura F001-00000002 (PDF A4)", "el cliente JUAN PEREZ",
 * "Excel de ventas del 2026-12-01 al 2026-12-27". Vacío si no hay datos que mostrar.
 */
export function referenciaAuditoria(registro: RegistroAuditoria): string {
  let datos: Record<string, unknown>;
  try {
    datos = registro.detalle ? (JSON.parse(registro.detalle) as Record<string, unknown>) : {};
  } catch {
    return '';
  }
  const texto = (clave: string) =>
    typeof datos[clave] === 'string' || typeof datos[clave] === 'number'
      ? String(datos[clave])
      : '';
  const partes: string[] = [];
  if (texto('Serie') && texto('Numero')) {
    const tipo = TIPOS[texto('TipoDocumento')] ?? '';
    partes.push(`${tipo} ${texto('Serie')}-${texto('Numero').padStart(8, '0')}`.trim());
  }
  if (texto('Reporte')) {
    partes.push(
      texto('Desde')
        ? `${texto('Reporte')} del ${texto('Desde')} al ${texto('Hasta')}`
        : texto('Reporte'),
    );
  }
  for (const clave of ['Nombre', 'Descripcion', 'Correo']) {
    if (texto(clave)) {
      partes.push(texto(clave));
    }
  }
  if (texto('Perfil')) {
    partes.push(`perfil ${texto('Perfil')}`);
  }
  if (texto('Archivo')) {
    partes.push(`(${texto('Archivo')})`);
  }
  if (typeof datos['Activo'] === 'boolean') {
    partes.push(datos['Activo'] ? '· activado' : '· desactivado');
  }
  return partes.join(' ');
}
