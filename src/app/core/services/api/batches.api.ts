import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { SunatBatch } from '../../models/document.model';

/** Consulta los resúmenes diarios y comunicaciones de baja de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class BatchesApi {
  private readonly http = inject(HttpClient);

  list(): Observable<SunatBatch[]> {
    return this.http.get<SunatBatch[]>(API.batches);
  }
}
