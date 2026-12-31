/** Permiso del sistema con su texto, agrupado por módulo (para la pantalla de perfiles). */
export interface InfoPermission {
  code: string;
  name: string;
  description: string;
}

export interface PermissionModule {
  name: string;
  permissions: InfoPermission[];
}

/** Perfil de acceso de la cuenta (Administrador, Emisor, Solo lectura o propios). */
export interface AccessRole {
  publicId: string;
  name: string;
  description: string | null;
  isAdmin: boolean;
  isPredefined: boolean;
  permissions: string[];
  /** Accesos que usan el perfil (en todas las empresas de la cuenta). */
  users: number;
}

export interface AccessRoleData {
  name: string;
  description: string | null;
  permissions: string[];
}

/** Persona con acceso a la empresa activa. */
export interface CompanyUserSummary {
  publicId: string;
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  email: string;
  role: { publicId: string; name: string };
  active: boolean;
  lastAccess: string | null;
  mustChangePassword: boolean;
  isSameYou: boolean;
  /**
   * Se le puede restablecer el acceso desde aquí (contraseña temporal nueva): solo personas cuya cuenta administra
   * esta cuenta, nunca uno mismo.
   */
  canReset: boolean;
}

/** Resultado de restablecer el acceso: la contraseña temporal (se muestra una sola vez). */
export interface ResetAccess {
  temporaryPassword: string;
  /** Tenía la verificación en dos pasos activa y se le desactivó (deberá activarla de nuevo). */
  deactivatedVerification: boolean;
}

export interface NewAccessData {
  email: string;
  names: string | null;
  paternalSurname: string | null;
  maternalSurname: string | null;
  publicIdRole: string;
}

/** Resultado de dar acceso: si se creó la cuenta, la contraseña temporal (se muestra una sola vez). */
export interface AddedUser {
  user: CompanyUserSummary;
  temporaryPassword: string | null;
  /** Se le envió una invitación por correo para crear su contraseña (no hay contraseña temporal). */
  sentInvitation?: boolean;
}
