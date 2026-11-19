/**
 * Centro de seguridad de la cuenta (API `perfil/seguridad`). Todo es opcional: se recomienda, nunca se exige.
 */
export interface EstadoSeguridad {
  correoConfirmado: boolean;
  /** Hay un proveedor de correo configurado (sin él no se envían enlaces ni códigos). */
  correoDisponible: boolean;
  mfaHabilitado: boolean;
  /** Códigos de recuperación sin usar (0 si la verificación en dos pasos está apagada). */
  codigosRecuperacionDisponibles: number;
  telefonoRegistrado: boolean;
  telefonoVerificado: boolean;
  /** Celular del perfil con solo los 3 últimos dígitos visibles ("••• ••• 321"), o null. */
  telefonoEnmascarado: string | null;
  /**
   * Medios disponibles para verificar el celular (mensaje de texto, llamada o WhatsApp). Vacío mientras no haya
   * proveedor. Es solo un respaldo: nunca reemplaza a la aplicación autenticadora.
   */
  canalesTelefono: CanalVerificacion[];
}

/** Cómo llega el código al celular. Los nombres que ve el usuario están en `NOMBRE_CANAL`. */
export type CanalVerificacion = 'Sms' | 'Llamada' | 'WhatsApp';

/** Nombre en lenguaje claro de cada medio. */
export const NOMBRE_CANAL: Record<CanalVerificacion, string> = {
  Sms: 'Mensaje de texto',
  Llamada: 'Llamada',
  WhatsApp: 'WhatsApp',
};

/** Evento de "Actividad reciente" de la cuenta. */
export interface EventoSeguridad {
  accion: string;
  /** Qué pasó, en lenguaje claro. */
  descripcion: string;
  /** Cuándo (UTC). */
  fecha: string;
  ip: string | null;
  /** Algo que conviene revisar (intento fallido, equipo nuevo, bloqueo). */
  alerta: boolean;
}

/** Token nuevo tras confirmar la contraseña (y el código) para una acción crítica. */
export interface TokenReautenticado {
  accessToken: string;
  accessTokenExpira: string;
}

/** Datos para agregar la cuenta a Microsoft Authenticator, Google Authenticator u otra aplicación. */
export interface ConfiguracionMfa {
  uriOtpauth: string;
  /** QR como imagen PNG (data URI) generada por la API, sin servicios externos. */
  qrPng: string;
  /** La misma clave, en grupos de cuatro, para escribirla a mano. */
  claveManual: string;
  /** Hasta cuándo se puede confirmar el primer código (UTC). */
  expira: string;
}

/** Códigos de recuperación: se muestran una sola vez (la API guarda solo su huella). */
export interface CodigosRecuperacion {
  codigos: string[];
}
