/**
 * Códigos de permiso (los mismos de la API: Common/Seguridad/Permisos.cs). Viajan en la sesión
 * (`empresa.permisos`) y deciden qué opciones del menú y qué botones se muestran. La API vuelve a
 * comprobarlos en cada llamada.
 */
export const PERMISSIONS = {
  viewDocuments: 'documents.view',
  documentsIssue: 'documents.issue',
  documentsVoid: 'documents.void',
  notesIssue: 'notes.issue',
  viewDespatchAdvices: 'despatchAdvices.view',
  issueDespatchAdvices: 'despatchAdvices.issue',
  viewCustomers: 'customers.view',
  customersEdit: 'customers.edit',
  viewProducts: 'products.view',
  productsEdit: 'products.edit',
  viewReports: 'reports.view',
  companyEdit: 'company.edit',
  credentialCompany: 'company.credentials',
  integrationsManage: 'integrations.manage',
  securityManage: 'security.manage',
  viewAudit: 'audit.view',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Motivos de nota de crédito que anulan la venta completa: además de emitir notas, exigen poder anular. */
export const VOIDING_NC_REASONS = ['01', '02', '06'];

/**
 * Permisos de plataforma (los mismos de la API: Common/Seguridad/PermisosPlataforma.cs). No dependen de la empresa: se
 * consultan con `AccesoPlataformaService`. Cada endpoint de plataforma vuelve a comprobarlos y exige confirmar la
 * identidad con verificación en dos pasos.
 */
export const PLATFORM_PERMISSIONS = {
  paymentsQuery: 'platform.payments.query',
  paymentsResolver: 'platform.payments.resolve',
  paymentsConfigure: 'platform.payments.configure',
  permissionsManage: 'platform.permissions.manage',
  auditQuery: 'platform.audit.query',
} as const;
