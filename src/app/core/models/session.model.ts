import { VerificationChannel } from './account-security.model';

/** Empresa (contribuyente) con la que el usuario puede trabajar, y su perfil en ella. */
export interface Company {
  publicId: string;
  ruc: string;
  legalName: string;
  /** Nombre del perfil del usuario en la empresa (Administrador, Vendedor, Supervisor, Contador, Solo lectura u otro). */
  role: string;
}

/** Empresa activa de la sesión: además, los permisos que le da su perfil. */
export interface SessionCompany extends Company {
  permissions: string[];
  /** Es el propietario de la cuenta: el único que ve y paga el plan. */
  isOwner?: boolean;
  /** La configuración inicial está completa (serie activa, certificado y usuario SOL). */
  completeSettings?: boolean;
}

export interface User {
  publicId: string;
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  email: string;
  emailConfirmed: boolean;
  /** Entró con una contraseña temporal: debe cambiarla antes de seguir. */
  mustChangePassword: boolean;
  /** Su contraseña ya cumplió el plazo configurado: se le recomienda cambiarla, sin obligarlo. */
  recommendPasswordChange?: boolean;
  /** Language chosen in the profile (BCP 47); the interface switches to it after signing in. */
  language?: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface RecordData {
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  email: string;
  password: string;
}

/**
 * Lo que devuelve la API al iniciar sesión, renovarla o cambiar de empresa.
 * El token es de una sola empresa. `empresa` es null si el usuario todavía no tiene ninguna o si tiene
 * varias y aún no eligió con cuál trabajar (`totalEmpresas` > 0): entonces se abre "Elige tu empresa".
 * El token de refresco no viene aquí: la API lo deja en una cookie HttpOnly.
 */
export interface Session {
  accessToken: string;
  expiresAt: string;
  user: User;
  company: SessionCompany | null;
  /** Empresas a las que el usuario tiene acceso. */
  companiesTotal: number;
}

/**
 * Respuesta 202 de iniciar sesión cuando la cuenta tiene verificación en dos pasos: la contraseña era correcta,
 * pero todavía no hay sesión ni token. Se presenta el código con `desafio` antes de `expiraEl`.
 */
export interface SecondFactorChallenge {
  requiresSecondFactor: true;
  challenge: string;
  expiresAt: string;
  /** Celular verificado como respaldo ("••• ••• 321"), o null si no hay. */
  maskedPhone?: string | null;
  /** Medios por los que se puede pedir un código de respaldo al celular (vacío sin proveedor). */
  phoneChannels?: VerificationChannel[];
}

/** Distingue la respuesta de iniciar sesión: sesión abierta o segundo paso pendiente. */
export function isChallenge(
  response: Session | SecondFactorChallenge,
): response is SecondFactorChallenge {
  return (response as SecondFactorChallenge).requiresSecondFactor === true;
}

/** Resultado de buscar empresas: una página corta y el total de coincidencias. */
export interface CompanyResult {
  items: Company[];
  total: number;
}

/** Error de la API (ProblemDetails). `errors` trae los errores por campo cuando el status es 400. */
export interface ProblemApi {
  status?: number;
  title?: string;
  errors?: Record<string, string[]>;
  /** Código para casos que el frontend trata aparte (`sesion-reemplazada`, `empresa-cambiada`). */
  code?: string;
  /** Identificador del texto en el catálogo del backend, si está disponible. */
  messageCode?: string | null;
  /** Identificadores de mensajes de validación por campo. */
  fieldMessageCodes?: Record<string, string[]>;
  /** Identificador de seguimiento para soporte, cuando el servidor lo proporciona. */
  traceId?: string;
  /** Con `reautenticacion-requerida`: además de la contraseña se pide el código de la aplicación. */
  requiresCode?: boolean;
}
