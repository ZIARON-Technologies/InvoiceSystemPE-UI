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
  },
  perfil: `${base}perfil`,
  empresas: `${base}empresas`,
  empresaActual: `${base}empresas/actual`,
  empresaConsultarRuc: `${base}empresas/consultar-ruc`,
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
  },
} as const;

/** Rutas de autenticación: el interceptor no intenta renovar la sesión cuando una de ellas responde 401. */
export const PREFIJO_AUTH = `${base}auth/`;
