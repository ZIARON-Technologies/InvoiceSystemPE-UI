import { tx } from '../i18n/tx';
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
  { value: 'comprobante.', get text() { return tx('sales.documents'); } },
  { value: 'guia-remision.', get text() { return tx('core.despatchAdvices'); } },
  { value: 'cliente.', get text() { return tx('layout.customers'); } },
  { value: 'producto.', text: 'Productos' },
  { value: 'serie.', get text() { return tx('common.series2'); } },
  { value: 'reporte.', get text() { return tx('core.exportedReports'); } },
  { value: 'empresa.', get text() { return tx('common.companyDetails'); } },
  { value: 'seguridad.usuario.', get text() { return tx('common.users'); } },
  { value: 'seguridad.perfil.', get text() { return tx('core.rolesPermissions'); } },
  { value: 'webhook.', text: 'Integraciones' },
  { value: 'access.denied', get text() { return tx('core.deniedAccessAttempts'); } },
];

/** Texto claro de cada acción conocida; las demás se muestran con su código. */
export const ACTION_TEXT: Readonly<Record<string, string>> = {
  get 'document.issued'() { return tx('core.issued'); },
  get 'document.requested-voiding'() { return tx('core.requestedVoiding'); },
  get 'document.resent'() { return tx('core.resentSunat'); },
  get 'document.email-sent'() { return tx('core.sentEmail'); },
  get 'document.created-shared-link'() { return tx('core.sharedLink'); },
  get 'document.revoked-link'() { return tx('core.revokedSharedLink'); },
  get 'document.downloaded'() { return tx('core.downloaded'); },
  get 'despatch-advice.issued'() { return tx('core.issuedDespatchAdvice'); },
  get 'customer.created'() { return tx('core.registeredCustomer'); },
  get 'customer.updated'() { return tx('core.modifiedCustomer'); },
  get 'customer.changed-status'() { return tx('core.activatedDeactivatedCustomer'); },
  get 'product.created'() { return tx('core.registeredProduct'); },
  get 'product.updated'() { return tx('core.modifiedProduct'); },
  get 'product.changed-status'() { return tx('core.activatedDeactivatedProduct'); },
  get 'series.created'() { return tx('core.createdSeries'); },
  get 'series.changed-status'() { return tx('core.activatedDeactivatedSeries'); },
  get 'report.exported'() { return tx('core.exported'); },
  get 'company.registered'() { return tx('core.registeredCompany'); },
  get 'company.updated'() { return tx('core.updatedCompanyDetails'); },
  get 'company.updated-logo'() { return tx('core.changedCompanyLogo'); },
  get 'company.deactivate'() { return tx('core.deactivatedCompany'); },
  get 'company.user-left'() { return tx('core.leftCompany'); },
  get 'company.withdrawn-access'() { return tx('core.removedUserSAccess'); },
  get 'company.reset-access'() { return tx('core.resetUserSAccess'); },
  get 'company.sunat-credentials.saved'() { return tx('core.savedDigitalCertificateSolPassword'); },
  get 'security.user.added'() { return tx('core.gaveAccess'); },
  get 'security.user.updated-access'() { return tx('core.changedAccess'); },
  get 'security.role.created'() { return tx('core.createdRole'); },
  get 'security.role.updated'() { return tx('core.modifiedRole'); },
  get 'security.role.deleted'() { return tx('core.deletedRole'); },
  get 'webhook.created'() { return tx('core.createdWebhook'); },
  get 'webhook.updated'() { return tx('core.modifiedWebhook'); },
  get 'webhook.regenerated-secret'() { return tx('core.regeneratedWebhookSecret'); },
  get 'webhook.deleted'() { return tx('core.deletedWebhook'); },
  get 'access.denied'() { return tx('core.attemptedActionWithoutPermission'); },
  get 'security.audit.query'() { return tx('core.viewedCompanyActivity'); },
};

const TYPES: Readonly<Record<string, string>> = {
  get '01'() { return tx('core.invoice'); },
  get '03'() { return tx('core.receipt'); },
  get '07'() { return tx('core.creditNote'); },
  get '08'() { return tx('core.debitNote'); },
  get '09'() { return tx('core.despatchAdvice'); },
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
  if (text(tx('common.series')) && text('Number')) {
    const type = TYPES[text('DocumentType')] ?? '';
    parts.push(`${type} ${text('Series')}-${text('Number').padStart(8, '0')}`.trim());
  }
  if (text('Report')) {
    parts.push(
      text(tx('common.from'))
        ? tx('core.from', { text: text('Report'), text2: text('From'), text3: text('Until') })
        : text('Report'),
    );
  }
  for (const key of [tx('common.name'), 'Description', tx('common.email')]) {
    if (text(key)) {
      parts.push(text(key));
    }
  }
  if (text(tx('security.role'))) {
    parts.push(tx('core.role', { text: text('Role') }));
  }
  if (text('File')) {
    parts.push(`(${text('File')})`);
  }
  if (typeof data['Active'] === 'boolean') {
    parts.push(data['Active'] ? tx('core.activated') : tx('core.deactivated'));
  }
  return parts.join(' ');
}
