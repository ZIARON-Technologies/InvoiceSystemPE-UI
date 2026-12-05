/**
 * Códigos de permiso (los mismos de la API: Common/Seguridad/Permisos.cs). Viajan en la sesión
 * (`empresa.permisos`) y deciden qué opciones del menú y qué botones se muestran. La API vuelve a
 * comprobarlos en cada llamada.
 */
export const PERMISOS = {
  comprobantesVer: 'comprobantes.ver',
  comprobantesEmitir: 'comprobantes.emitir',
  comprobantesAnular: 'comprobantes.anular',
  clientesVer: 'clientes.ver',
  clientesEditar: 'clientes.editar',
  productosVer: 'productos.ver',
  productosEditar: 'productos.editar',
  reportesVer: 'reportes.ver',
  empresaEditar: 'empresa.editar',
  seguridadAdministrar: 'seguridad.administrar',
} as const;

export type Permiso = (typeof PERMISOS)[keyof typeof PERMISOS];

/**
 * Permisos de plataforma (los mismos de la API: Common/Seguridad/PermisosPlataforma.cs). No dependen de la empresa: se
 * consultan con `AccesoPlataformaService`. Cada endpoint de plataforma vuelve a comprobarlos y exige confirmar la
 * identidad con verificación en dos pasos.
 */
export const PERMISOS_PLATAFORMA = {
  pagosConsultar: 'plataforma.pagos.consultar',
  pagosResolver: 'plataforma.pagos.resolver',
  pagosConfigurar: 'plataforma.pagos.configurar',
  permisosAdministrar: 'plataforma.permisos.administrar',
  auditoriaConsultar: 'plataforma.auditoria.consultar',
} as const;
