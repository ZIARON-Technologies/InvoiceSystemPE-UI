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

/**
 * Catálogos SUNAT de solo lectura usados por los formularios de emisión: 09 y 10 (motivos de nota), 18 y 20
 * (modalidad y motivo de traslado), 54 (bienes y servicios sujetos a detracción), 59 (medios de pago) y 61
 * (documentos relacionados al traslado).
 */
@Injectable({ providedIn: 'root' })
export class CatalogosApi {
  private readonly http = inject(HttpClient);
  obtener(numero: '09' | '10' | '18' | '20' | '54' | '59' | '61'): Observable<CatalogoSunat> {
    return this.http.get<CatalogoSunat>(`${API.catalogos}/${numero}`);
  }
}
