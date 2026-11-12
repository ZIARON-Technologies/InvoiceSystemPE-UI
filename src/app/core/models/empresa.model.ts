/** Datos de la empresa para registrarla o editarla (el RUC no se edita). */
export interface DatosEmpresa {
  ruc?: string;
  razonSocial: string;
  nombreComercial: string | null;
  direccion: string;
  urbanizacion: string | null;
  ubigeo: string;
  correo: string | null;
  telefono: string | null;
}

export interface EmpresaDetalle {
  idPublico: string;
  ruc: string;
  razonSocial: string;
  nombreComercial: string | null;
  direccion: string;
  urbanizacion: string | null;
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  correo: string | null;
  telefono: string | null;
  ambiente: 'Beta' | 'Produccion';
  configuracionCompleta: boolean;
}

/** Distrito del Perú con su código de ubigeo (INEI). */
export interface Ubigeo {
  codigo: string;
  departamento: string;
  provincia: string;
  distrito: string;
}
