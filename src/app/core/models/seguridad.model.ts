/** Permiso del sistema con su texto, agrupado por módulo (para la pantalla de perfiles). */
export interface PermisoInfo {
  codigo: string;
  nombre: string;
  descripcion: string;
}

export interface ModuloPermisos {
  nombre: string;
  permisos: PermisoInfo[];
}

/** Perfil de acceso de la cuenta (Administrador, Emisor, Solo lectura o propios). */
export interface PerfilAcceso {
  idPublico: string;
  nombre: string;
  descripcion: string | null;
  esAdministrador: boolean;
  esPredefinido: boolean;
  permisos: string[];
  /** Accesos que usan el perfil (en todas las empresas de la cuenta). */
  usuarios: number;
}

export interface DatosPerfilAcceso {
  nombre: string;
  descripcion: string | null;
  permisos: string[];
}

/** Persona con acceso a la empresa activa. */
export interface UsuarioEmpresa {
  idPublico: string;
  nombres: string;
  apellidos: string;
  correo: string;
  perfil: { idPublico: string; nombre: string };
  activo: boolean;
  ultimoAcceso: string | null;
  debeCambiarClave: boolean;
  esUstedMismo: boolean;
}

export interface DatosNuevoAcceso {
  correo: string;
  nombres: string | null;
  apellidos: string | null;
  perfilIdPublico: string;
}

/** Resultado de dar acceso: si se creó la cuenta, la contraseña temporal (se muestra una sola vez). */
export interface UsuarioAgregado {
  usuario: UsuarioEmpresa;
  claveTemporal: string | null;
}
