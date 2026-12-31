/** Datos de la empresa para registrarla o editarla (el RUC no se edita). */
export interface CompanyData {
  ruc?: string;
  legalName: string;
  tradeName: string | null;
  address: string;
  neighborhood: string | null;
  ubigeo: string;
  email: string | null;
  phone: string | null;
  /** Cuenta de detracciones del Banco de la Nación (opcional; se propone al emitir con detracción). */
  detractionAccount?: string | null;
}

export interface CompanyDetail {
  publicId: string;
  ruc: string;
  legalName: string;
  tradeName: string | null;
  address: string;
  neighborhood: string | null;
  ubigeo: string;
  department: string;
  province: string;
  district: string;
  email: string | null;
  phone: string | null;
  environment: 'Beta' | 'Production';
  completeSettings: boolean;
  detractionAccount?: string | null;
}

export interface CompanyRucQuery {
  ruc: string;
  legalName: string;
  address: string | null;
  neighborhood: string | null;
  ubigeo: string | null;
  district: string | null;
  province: string | null;
  department: string | null;
  status: string | null;
  condition: string | null;
}

/** Distrito del Perú con su código de ubigeo (INEI). */
export interface Ubigeo {
  code: string;
  department: string;
  province: string;
  district: string;
}
