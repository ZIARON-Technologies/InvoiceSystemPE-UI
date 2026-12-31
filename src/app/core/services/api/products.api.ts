import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { ProductData, ProductPage, Product } from '../../models/product.model';

/** Productos y servicios de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class ProductsApi {
  private readonly http = inject(HttpClient);

  search(filter: {
    search: string;
    includeInactive: boolean;
    page: number;
    size: number;
    /** Familia de afectación del IGV: 10 gravado, 20 exonerado, 30 inafecto. */
    igvAffectationType?: string;
  }): Observable<ProductPage> {
    const params = Object.fromEntries(
      Object.entries(filter).filter(([, value]) => value !== '' && value !== undefined),
    ) as Record<string, string | number | boolean>;
    return this.http.get<ProductPage>(API.products, { params });
  }

  create(data: ProductData): Observable<Product> {
    return this.http.post<Product>(API.products, data);
  }

  update(publicId: string, data: ProductData): Observable<Product> {
    return this.http.put<Product>(`${API.products}/${publicId}`, data);
  }

  changeStatus(publicId: string, active: boolean): Observable<Product> {
    return this.http.put<Product>(`${API.products}/${publicId}/status`, { active });
  }
}
