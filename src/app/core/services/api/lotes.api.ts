import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { LoteSunat } from '../../models/comprobante.model';

/** Consulta los resúmenes diarios y comunicaciones de baja de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class LotesApi {
  private readonly http = inject(HttpClient);

  listar(): Observable<LoteSunat[]> {
    return this.http.get<LoteSunat[]>(API.lotes);
  }
}
