/** Registro de la actividad de la empresa (`GET api/security/audit`). Sin IP ni identificadores internos. */
export interface AuditRecord {
  date: string;
  action: string;
  result: 'success' | 'denied' | 'failed';
  entity: string | null;
  userEmail: string | null;
  correlation: string | null;
  /** Identificador público del registro afectado (comprobante, cliente…). */
  entityId?: string | null;
  /** Datos de la acción en JSON (serie y número, nombre, período…), sin datos sensibles. */
  detail?: string | null;
}

/** Página sin total: `haySiguiente` indica si hay más registros. */
export interface AuditPage<T> {
  items: T[];
  pageNumber: number;
  size: number;
  nextHas: boolean;
}

/** Filtros de la actividad. Las fechas van en UTC (ISO 8601). */
export interface AuditFilters {
  action?: string | null;
  result?: string | null;
  from?: string | null;
  until?: string | null;
  /** Solo la actividad de esta persona. */
  userId?: string | null;
  pageNumber: number;
  size: number;
}

/** Grupos de acciones para filtrar, en lenguaje claro. El valor es el inicio del código de acción. */
export const ACTION_GROUPS: readonly { value: string; text: string }[] = [
  { value: 'comprobante.', text: 'Comprobantes' },
  { value: 'guia-remision.', text: 'Guías de remisión' },
  { value: 'cliente.', text: 'Clientes' },
  { value: 'producto.', text: 'Productos' },
  { value: 'serie.', text: 'Series' },
  { value: 'reporte.', text: 'Reportes exportados' },
  { value: 'empresa.', text: 'Datos de la empresa' },
  { value: 'seguridad.usuario.', text: 'Usuarios' },
  { value: 'seguridad.perfil.', text: 'Perfiles y permisos' },
  { value: 'webhook.', text: 'Integraciones' },
  { value: 'access.denied', text: 'Accesos denegados' },
];

/** Texto claro de cada acción conocida; las demás se muestran con su código. */
export const ACTION_TEXT: Readonly<Record<string, string>> = {
  'document.issued': 'Emitió',
  'document.requested-voiding': 'Solicitó la anulación de',
  'document.resent': 'Reenvió a SUNAT',
  'document.email-sent': 'Envió por correo',
  'document.created-shared-link': 'Compartió por enlace',
  'document.revoked-link': 'Revocó el enlace compartido de',
  'document.downloaded': 'Descargó',
  'despatch-advice.issued': 'Emitió una guía de remisión',
  'customer.created': 'Registró el cliente',
  'customer.updated': 'Modificó el cliente',
  'customer.changed-status': 'Activó o desactivó el cliente',
  'product.created': 'Registró el producto',
  'product.updated': 'Modificó el producto',
  'product.changed-status': 'Activó o desactivó el producto',
  'series.created': 'Creó una serie',
  'series.changed-status': 'Activó o desactivó una serie',
  'report.exported': 'Exportó',
  'company.registered': 'Registró la empresa',
  'company.updated': 'Actualizó los datos de la empresa',
  'company.updated-logo': 'Cambió el logo de la empresa',
  'company.deactivate': 'Desactivó la empresa',
  'company.user-left': 'Se desligó de la empresa',
  'company.withdrawn-access': 'Quitó el acceso de un usuario',
  'company.reset-access': 'Restableció el acceso de un usuario',
  'company.sunat-credentials.saved': 'Guardó el certificado digital y la clave SOL',
  'security.user.added': 'Dio acceso a',
  'security.user.updated-access': 'Cambió el acceso de',
  'security.role.created': 'Creó el perfil',
  'security.role.updated': 'Modificó el perfil',
  'security.role.deleted': 'Eliminó el perfil',
  'webhook.created': 'Creó un webhook',
  'webhook.updated': 'Modificó un webhook',
  'webhook.regenerated-secret': 'Regeneró el secreto de un webhook',
  'webhook.deleted': 'Eliminó un webhook',
  'access.denied': 'Intentó una acción sin permiso',
  'security.audit.query': 'Consultó la actividad de la empresa',
};

const TYPES: Readonly<Record<string, string>> = {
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
export function auditReference(record: AuditRecord): string {
  let data: Record<string, unknown>;
  try {
    data = record.detail ? (JSON.parse(record.detail) as Record<string, unknown>) : {};
  } catch {
    return '';
  }
  const text = (key: string) =>
    typeof data[key] === 'string' || typeof data[key] === 'number'
      ? String(data[key])
      : '';
  const parts: string[] = [];
  if (text('Series') && text('Number')) {
    const type = TYPES[text('DocumentType')] ?? '';
    parts.push(`${type} ${text('Series')}-${text('Number').padStart(8, '0')}`.trim());
  }
  if (text('Report')) {
    parts.push(
      text('From')
        ? `${text('Report')} del ${text('From')} al ${text('Until')}`
        : text('Report'),
    );
  }
  for (const key of ['Name', 'Description', 'Email']) {
    if (text(key)) {
      parts.push(text(key));
    }
  }
  if (text('Role')) {
    parts.push(`perfil ${text('Role')}`);
  }
  if (text('File')) {
    parts.push(`(${text('File')})`);
  }
  if (typeof data['Active'] === 'boolean') {
    parts.push(data['Active'] ? '· activado' : '· desactivado');
  }
  return parts.join(' ');
}
