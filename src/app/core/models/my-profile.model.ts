/** "Mi perfil": datos de la persona que usa el sistema. */
export interface UserRole {
  publicId: string;
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  email: string;
  phone: string | null;
  emailConfirmed: boolean;
  createdAt: string;
  lastAccess: string | null;
}

export interface RoleData {
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  phone: string | null;
}

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}
