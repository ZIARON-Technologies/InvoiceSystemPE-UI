import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import {
  CompanyRucQuery,
  CompanyData,
  CompanyDetail,
  Ubigeo,
} from '../../models/company.model';
import { CompanyResult } from '../../models/session.model';

/** Empresas del usuario, registro de empresas y datos de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class CompaniesApi {
  private readonly http = inject(HttpClient);

  /**
   * Busca por RUC o razón social, sin distinguir tildes ni mayúsculas, las usadas más recientemente
   * primero. Con el texto vacío devuelve todas. Paginado: `top` por página, `pagina` desde 1.
   */
  search(text: string, top: number, page = 1): Observable<CompanyResult> {
    const params: Record<string, string | number> = { top, page };
    if (text.trim()) {
      params['search'] = text.trim();
    }
    return this.http.get<CompanyResult>(API.companies, { params });
  }

  /** Registra una empresa; quien la registra queda como su administrador. */
  register(data: CompanyData): Observable<CompanyDetail> {
    return this.http.post<CompanyDetail>(API.companies, data);
  }

  getCurrent(): Observable<CompanyDetail> {
    return this.http.get<CompanyDetail>(API.currentCompany);
  }

  /** Quita el acceso de quien inició sesión a la empresa activa (baja lógica; la API pide reautenticación). */
  exitCurrent(): Observable<void> {
    return this.http.post<void>(API.companyExit, null);
  }

  /** Desactiva la empresa activa para todos, sin borrar su información (solo la persona dueña de la cuenta). */
  deactivateCurrent(): Observable<void> {
    return this.http.post<void>(API.companyDeactivate, null);
  }

  queryRuc(ruc: string): Observable<CompanyRucQuery> {
    return this.http.get<CompanyRucQuery>(API.companyQueryRuc, { params: { ruc } });
  }

  updateCurrent(data: CompanyData): Observable<CompanyDetail> {
    return this.http.put<CompanyDetail>(API.currentCompany, data);
  }

  /** Logo de la empresa activa (PNG o JPG en Base64); `contenidoBase64` vacío si no tiene. */
  getLogo(): Observable<CompanyLogo> {
    return this.http.get<CompanyLogo>(API.logoCompany);
  }

  /** Guarda o reemplaza el logo (PNG o JPG de hasta 500 KB): sale en el PDF A4 y en el ticket. */
  saveLogo(base64Content: string): Observable<CompanyLogo> {
    return this.http.put<CompanyLogo>(API.logoCompany, { base64Content });
  }

  removeLogo(): Observable<boolean> {
    return this.http.delete<boolean>(API.logoCompany);
  }

  /** Distritos por nombre ("miraflores") o por código de ubigeo. */
  searchUbigeos(text: string): Observable<Ubigeo[]> {
    return this.http.get<Ubigeo[]>(API.ubigeos, { params: { search: text, max: 12 } });
  }
}

/** Logo de la empresa en Base64. */
export interface CompanyLogo {
  base64Content: string | null;
  contentType?: string | null;
}
