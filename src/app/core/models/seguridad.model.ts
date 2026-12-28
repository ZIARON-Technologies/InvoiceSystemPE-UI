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
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  perfil: { idPublico: string; nombre: string };
  activo: boolean;
  ultimoAcceso: string | null;
  debeCambiarClave: boolean;
  esUstedMismo: boolean;
  /**
   * Se le puede restablecer el acceso desde aquí (contraseña temporal nueva): solo personas cuya cuenta administra
   * esta cuenta, nunca uno mismo.
   */
  puedeRestablecer: boolean;
}

/** Resultado de restablecer el acceso: la contraseña temporal (se muestra una sola vez). */
export interface AccesoRestablecido {
  claveTemporal: string;
  /** Tenía la verificación en dos pasos activa y se le desactivó (deberá activarla de nuevo). */
  verificacionDesactivada: boolean;
}

export interface DatosNuevoAcceso {
  correo: string;
  nombres: string | null;
  apellidoPaterno: string | null;
  apellidoMaterno: string | null;
  perfilIdPublico: string;
}

/** Resultado de dar acceso: si se creó la cuenta, la contraseña temporal (se muestra una sola vez). */
export interface UsuarioAgregado {
  usuario: UsuarioEmpresa;
  claveTemporal: string | null;
  /** Se le envió una invitación por correo para crear su contraseña (no hay contraseña temporal). */
  invitacionEnviada?: boolean;
}
