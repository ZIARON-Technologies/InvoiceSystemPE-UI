import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

export interface SunatCatalogItem {
  code: string;
  description: string;
  validFrom: string | null;
  validUntil: string | null;
}
interface SunatCatalogData {
  items: SunatCatalogItem[];
}

/**
 * Catálogos SUNAT de solo lectura usados por los formularios de emisión: 09 y 10 (motivos de nota), 18 y 20
 * (modalidad y motivo de traslado), 54 (bienes y servicios sujetos a detracción), 59 (medios de pago) y 61
 * (documentos relacionados al traslado).
 */
@Injectable({ providedIn: 'root' })
export class CatalogsApi {
  private readonly http = inject(HttpClient);
  get(number: '09' | '10' | '18' | '20' | '54' | '59' | '61'): Observable<SunatCatalogData> {
    return this.http.get<SunatCatalogData>(`${API.catalogs}/${number}`);
  }
}
