import { environment } from '../../../environments/environment';

const base = environment.apiUrl;

/** Rutas de la API. Todas cuelgan de `environment.apiUrl`. */
export const API = {
  auth: {
    registro: `${base}auth/registro`,
    iniciarSesion: `${base}auth/iniciar-sesion`,
    renovar: `${base}auth/renovar`,
    cerrarSesion: `${base}auth/cerrar-sesion`,
    empresa: `${base}auth/empresa`,
    cambiarClave: `${base}auth/cambiar-clave`,
    recuperarClave: `${base}auth/recuperar-clave`,
    reenviarConfirmacion: `${base}auth/reenviar-confirmacion`,
    confirmarCorreo: `${base}auth/confirmar-correo`,
    restablecerClave: `${base}auth/restablecer-clave`,
    segundoFactor: `${base}auth/segundo-factor`,
    recuperarClaveCodigo: `${base}auth/recuperar-clave/codigo`,
    restablecerClaveCodigo: `${base}auth/restablecer-clave/codigo`,
    reenviarConfirmacionCodigo: `${base}auth/reenviar-confirmacion/codigo`,
    confirmarCorreoCodigo: `${base}auth/confirmar-correo/codigo`,
    segundoFactorTelefono: `${base}auth/segundo-factor/telefono`,
  },
  perfil: `${base}perfil`,
  perfilSeguridad: {
    estado: `${base}perfil/seguridad`,
    iniciarMfa: `${base}perfil/seguridad/mfa/iniciar`,
    confirmarMfa: `${base}perfil/seguridad/mfa/confirmar`,
    codigosRecuperacion: `${base}perfil/seguridad/mfa/codigos-recuperacion`,
    desactivarMfa: `${base}perfil/seguridad/mfa/desactivar`,
    telefonoCodigo: `${base}perfil/seguridad/telefono/codigo`,
    telefonoVerificar: `${base}perfil/seguridad/telefono/verificar`,
    actividad: `${base}perfil/seguridad/actividad`,
    reautenticar: `${base}perfil/seguridad/reautenticar`,
  },
  empresas: `${base}empresas`,
  empresaActual: `${base}empresas/actual`,
  empresaConsultarRuc: `${base}empresas/consultar-ruc`,
  empresaSalir: `${base}empresas/actual/salir`,
  empresaDesactivar: `${base}empresas/actual/desactivar`,
  ubigeos: `${base}catalogos/ubigeos`,
  catalogos: `${base}catalogos`,
  seguridad: {
    permisos: `${base}seguridad/permisos`,
    perfiles: `${base}seguridad/perfiles`,
    usuarios: `${base}seguridad/usuarios`,
  },
  clientes: `${base}clientes`,
  productos: `${base}productos`,
  series: `${base}series`,
  seriesTiposDocumento: `${base}series/tipos-documento`,
  comprobantes: `${base}comprobantes`,
  comprobantesPublicos: `${base}publico/comprobantes`,
  descargasMasivas: `${base}comprobantes/descargas-masivas`,
  guiasRemision: `${base}guias-remision`,
  webhooks: `${base}webhooks`,
  lotes: `${base}lotes`,
  apiKeys: `${base}configuracion/api-keys`,
  plan: `${base}configuracion/plan`,
  planesCatalogo: `${base}configuracion/plan/catalogo`,
  certificado: `${base}configuracion/certificado`,
  panel: {
    base: `${base}panel`,
    multiempresa: `${base}panel/multiempresa`,
    ventas: `${base}panel/ventas`,
    exportarVentas: `${base}panel/ventas/exportar`,
    exportarSire: `${base}panel/ventas/exportar-sire`,
  },
} as const;

/** Rutas de autenticación: el interceptor no intenta renovar la sesión cuando una de ellas responde 401. */
export const PREFIJO_AUTH = `${base}auth/`;
