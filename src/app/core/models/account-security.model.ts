import { tx } from '../i18n/tx';
/**
 * Centro de seguridad de la cuenta (API `perfil/seguridad`). Todo es opcional: se recomienda, nunca se exige.
 */
export interface SecurityStatus {
  emailConfirmed: boolean;
  /** Hay un proveedor de correo configurado (sin él no se envían enlaces ni códigos). */
  availableEmail: boolean;
  mfaEnabled: boolean;
  /** Códigos de recuperación sin usar (0 si la verificación en dos pasos está apagada). */
  availableRecoveryCodes: number;
  registeredPhone: boolean;
  phoneVerified: boolean;
  /** Celular del perfil con solo los 3 últimos dígitos visibles ("••• ••• 321"), o null. */
  maskedPhone: string | null;
  /**
   * Medios disponibles para verificar el celular (mensaje de texto, llamada o WhatsApp). Vacío mientras no haya
   * proveedor. Es solo un respaldo: nunca reemplaza a la aplicación autenticadora.
   */
  phoneChannels: VerificationChannel[];
}

/** Cómo llega el código al celular. Los nombres que ve el usuario están en `NOMBRE_CANAL`. */
export type VerificationChannel = 'Sms' | 'Call' | 'WhatsApp';

/** Nombre en lenguaje claro de cada medio. */
export const CHANNEL_NAME: Record<VerificationChannel, string> = {
  get Sms() { return tx('core.textMessage'); },
  Call: 'Call',
  WhatsApp: 'WhatsApp',
};

/** Evento de "Actividad reciente" de la cuenta. */
export interface SecurityEvent {
  action: string;
  /** Qué pasó, en lenguaje claro. */
  description: string;
  /** Cuándo (UTC). */
  date: string;
  ip: string | null;
  /** Algo que conviene revisar (intento fallido, equipo nuevo, bloqueo). */
  alert: boolean;
}

/** Token nuevo tras confirmar la contraseña (y el código) para una acción crítica. */
export interface ReauthenticatedToken {
  accessToken: string;
  accessTokenExpires: string;
}

/** Datos para agregar la cuenta a Microsoft Authenticator, Google Authenticator u otra aplicación. */
export interface MfaSettings {
  uriOtpauth: string;
  /** QR como imagen PNG (data URI) generada por la API, sin servicios externos. */
  qrPng: string;
  /** La misma clave, en grupos de cuatro, para escribirla a mano. */
  manualKey: string;
  /** Hasta cuándo se puede confirmar el primer código (UTC). */
  expires: string;
}

/** Códigos de recuperación: se muestran una sola vez (la API guarda solo su huella). */
export interface RecoveryCodes {
  codes: string[];
}
