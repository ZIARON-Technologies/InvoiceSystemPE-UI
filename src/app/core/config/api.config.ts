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
  ubigeos: `${base}catalogos/ubigeos`,
  seguridad: {
    permisos: `${base}seguridad/permisos`,
    perfiles: `${base}seguridad/perfiles`,
    usuarios: `${base}seguridad/usuarios`,
  },
  clientes: `${base}clientes`,
  series: `${base}series`,
  seriesTiposDocumento: `${base}series/tipos-documento`,
  comprobantes: `${base}comprobantes`,
} as const;

/** Rutas de autenticación: el interceptor no intenta renovar la sesión cuando una de ellas responde 401. */
export const PREFIJO_AUTH = `${base}auth/`;
