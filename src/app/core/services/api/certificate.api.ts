import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Estado público de las credenciales SUNAT de la empresa activa. */
export interface CompanyCredential {
  solUser: string | null;
  certificateExpiresAt: string | null;
  holderCertificate: string | null;
  configured: boolean;
}

/** Datos sensibles que se envían para guardar o reemplazar las credenciales. */
export interface CompanyCredentialData {
  solUser: string;
  solPassword: string;
  base64Certificate: string;
  certificatePassword: string;
}

/** Consulta y actualiza las credenciales SUNAT de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class CertificateApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el estado y metadatos no sensibles del certificado configurado. */
  get(): Observable<CompanyCredential> {
    return this.http.get<CompanyCredential>(API.certificate);
  }

  /** Guarda las credenciales y el certificado usando el canal protegido de la API. */
  save(d: CompanyCredentialData): Observable<CompanyCredential> {
    return this.http.put<CompanyCredential>(API.certificate, d);
  }
}
