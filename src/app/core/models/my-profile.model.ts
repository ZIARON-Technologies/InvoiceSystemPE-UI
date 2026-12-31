/** "Mi perfil": datos de la persona que usa el sistema. */
export interface UserProfile {
  publicId: string;
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  email: string;
  phone: string | null;
  emailConfirmed: boolean;
  createdAt: string;
  lastAccess: string | null;
  /** Language chosen for the app, emails and documents (BCP 47). */
  language: string;
}

export interface ProfileData {
  names: string;
  paternalSurname: string;
  maternalSurname: string;
  phone: string | null;
  /** Language for the app, emails and documents (BCP 47). */
  language?: string | null;
}

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}
