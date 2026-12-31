import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { Customer, DocumentQuery, CustomerData, Page } from '../../models/customer.model';

/** Clientes de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly http = inject(HttpClient);

  search(filter: {
    search: string;
    includeInactive: boolean;
    page: number;
    size: number;
  }): Observable<Page<Customer>> {
    const params: Record<string, string | number | boolean> = {
      includeInactive: filter.includeInactive,
      page: filter.page,
      size: filter.size,
    };
    if (filter.search.trim()) {
      params['search'] = filter.search.trim();
    }
    return this.http.get<Page<Customer>>(API.customers, { params });
  }

  /**
   * Busca un documento para completar el cliente al emitir: primero en los clientes de la empresa y luego en
   * SUNAT (RUC) o RENIEC (DNI). Responde 404 si no se encontró.
   */
  query(documentType: string, number: string): Observable<DocumentQuery> {
    return this.http.get<DocumentQuery>(`${API.customers}/query`, {
      params: { documentType, number },
    });
  }

  create(data: CustomerData): Observable<Customer> {
    return this.http.post<Customer>(API.customers, data);
  }

  update(publicId: string, data: CustomerData): Observable<Customer> {
    return this.http.put<Customer>(`${API.customers}/${publicId}`, data);
  }

  changeStatus(publicId: string, active: boolean): Observable<Customer> {
    return this.http.put<Customer>(`${API.customers}/${publicId}/status`, { active });
  }
}
