import { CanalVerificacion } from './seguridad-cuenta.model';

/** Empresa (contribuyente) con la que el usuario puede trabajar, y su perfil en ella. */
export interface Empresa {
  idPublico: string;
  ruc: string;
  razonSocial: string;
  /** Nombre del perfil del usuario en la empresa (Administrador, Vendedor, Supervisor, Contador, Solo lectura u otro). */
  perfil: string;
}

/** Empresa activa de la sesión: además, los permisos que le da su perfil. */
export interface EmpresaSesion extends Empresa {
  permisos: string[];
  /** Es el propietario de la cuenta: el único que ve y paga el plan. */
  esPropietario?: boolean;
  /** La configuración inicial está completa (serie activa, certificado y usuario SOL). */
  configuracionCompleta?: boolean;
}

export interface Usuario {
  idPublico: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  correoConfirmado: boolean;
  /** Entró con una contraseña temporal: debe cambiarla antes de seguir. */
  debeCambiarClave: boolean;
  /** Su contraseña ya cumplió el plazo configurado: se le recomienda cambiarla, sin obligarlo. */
  recomendarCambioClave?: boolean;
}

/** Enlace de recuperación abierto: token del formulario (solo en memoria) y su vencimiento. */
export interface EnlaceRecuperacionAbierto {
  token: string;
  expira: string;
}

export interface Credenciales {
  correo: string;
  clave: string;
}

export interface DatosRegistro {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  clave: string;
}

/**
 * Lo que devuelve la API al iniciar sesión, renovarla o cambiar de empresa.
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

/**
 * Respuesta 202 de iniciar sesión cuando la cuenta tiene verificación en dos pasos: la contraseña era correcta,
 * pero todavía no hay sesión ni token. Se presenta el código con `desafio` antes de `expiraEl`.
 */
export interface DesafioSegundoFactor {
  requiereSegundoFactor: true;
  desafio: string;
  expiraEl: string;
  /** Celular verificado como respaldo ("••• ••• 321"), o null si no hay. */
  telefonoEnmascarado?: string | null;
  /** Medios por los que se puede pedir un código de respaldo al celular (vacío sin proveedor). */
  canalesTelefono?: CanalVerificacion[];
}

/** Distingue la respuesta de iniciar sesión: sesión abierta o segundo paso pendiente. */
export function esDesafio(
  respuesta: Sesion | DesafioSegundoFactor,
): respuesta is DesafioSegundoFactor {
  return (respuesta as DesafioSegundoFactor).requiereSegundoFactor === true;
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
  /** Identificador del texto en el catálogo del backend, si está disponible. */
  codigoMensaje?: string | null;
  /** Identificadores de mensajes de validación por campo. */
  codigosMensajeCampo?: Record<string, string[]>;
  /** Identificador de seguimiento para soporte, cuando el servidor lo proporciona. */
  traceId?: string;
  /** Con `reautenticacion-requerida`: además de la contraseña se pide el código de la aplicación. */
  requiereCodigo?: boolean;
}
