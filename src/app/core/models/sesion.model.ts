/** Empresa (contribuyente) con la que el usuario puede trabajar, y su perfil en ella. */
export interface Empresa {
  idPublico: string;
  ruc: string;
  razonSocial: string;
  /** Nombre del perfil del usuario en la empresa (Administrador, Emisor, Solo lectura u otro). */
  perfil: string;
}

/** Empresa activa de la sesión: además, los permisos que le da su perfil. */
export interface EmpresaSesion extends Empresa {
  permisos: string[];
}

export interface Usuario {
  idPublico: string;
  nombres: string;
  apellidos: string;
  correo: string;
  correoConfirmado: boolean;
  /** Entró con una contraseña temporal: debe cambiarla antes de seguir. */
  debeCambiarClave: boolean;
}

export interface Credenciales {
  correo: string;
  clave: string;
}

export interface DatosRegistro {
  nombres: string;
  apellidos: string;
  correo: string;
  clave: string;
}

/**
 * Lo que devuelve la API al registrarse, iniciar sesión, renovarla o cambiar de empresa.
 * El token es de una sola empresa. `empresa` es null si el usuario todavía no tiene ninguna o si tiene
 * varias y aún no eligió con cuál trabajar (`totalEmpresas` > 0): entonces se abre "Elige tu empresa".
 * El token de refresco no viene aquí: la API lo deja en una cookie HttpOnly.
 */
export interface Sesion {
  accessToken: string;
  expiraEl: string;
  usuario: Usuario;
  empresa: EmpresaSesion | null;
  /** Empresas a las que el usuario tiene acceso. */
  totalEmpresas: number;
}

/** Resultado de buscar empresas: una página corta y el total de coincidencias. */
export interface ResultadoEmpresas {
  items: Empresa[];
  total: number;
}

/** Error de la API (ProblemDetails). `errors` trae los errores por campo cuando el status es 400. */
export interface ProblemaApi {
  status?: number;
  title?: string;
  errors?: Record<string, string[]>;
  /** Código para casos que el frontend trata aparte (`sesion-reemplazada`, `empresa-cambiada`). */
  codigo?: string;
}
