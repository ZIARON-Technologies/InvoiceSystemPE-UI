/** "Mi perfil": datos de la persona que usa el sistema. */
export interface PerfilUsuario {
  idPublico: string;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string | null;
  correoConfirmado: boolean;
  creadoEl: string;
  ultimoAcceso: string | null;
}

export interface DatosPerfil {
  nombres: string;
  apellidos: string;
  telefono: string | null;
}

export interface CambioClave {
  claveActual: string;
  claveNueva: string;
}
