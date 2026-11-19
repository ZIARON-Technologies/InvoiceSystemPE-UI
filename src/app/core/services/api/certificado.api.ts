import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Estado público de las credenciales SUNAT de la empresa activa. */
export interface CredencialEmpresa {
  usuarioSol: string | null;
  certificadoVence: string | null;
  certificadoTitular: string | null;
  configurada: boolean;
}

/** Datos sensibles que se envían para guardar o reemplazar las credenciales. */
export interface DatosCredencialEmpresa {
  usuarioSol: string;
  claveSol: string;
  certificadoBase64: string;
  claveCertificado: string;
}

/** Consulta y actualiza las credenciales SUNAT de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class CertificadoApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el estado y metadatos no sensibles del certificado configurado. */
  obtener(): Observable<CredencialEmpresa> {
    return this.http.get<CredencialEmpresa>(API.certificado);
  }

  /** Guarda las credenciales y el certificado usando el canal protegido de la API. */
  guardar(d: DatosCredencialEmpresa): Observable<CredencialEmpresa> {
    return this.http.put<CredencialEmpresa>(API.certificado, d);
  }
}
