import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

export interface ItemCatalogoSunat {
  codigo: string;
  descripcion: string;
  vigenteDesde: string | null;
  vigenteHasta: string | null;
}
interface CatalogoSunat {
  items: ItemCatalogoSunat[];
}

/** Catálogos SUNAT de solo lectura usados por los formularios de emisión. */
@Injectable({ providedIn: 'root' })
export class CatalogosApi {
  private readonly http = inject(HttpClient);
  obtener(numero: '09' | '10'): Observable<CatalogoSunat> {
    return this.http.get<CatalogoSunat>(`${API.catalogos}/${numero}`);
  }
}
