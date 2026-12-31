import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { AuditFilters, AuditPage, AuditRecord } from '../../models/audit.model';

/**
 * Actividad de la empresa activa (permiso seguridad.administrar). La API pide confirmar la identidad y siempre
 * limita la consulta a la empresa de la sesión.
 */
@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);

  activity(filters: AuditFilters): Observable<AuditPage<AuditRecord>> {
    let params = new HttpParams()
      .set('pageNumber', filters.pageNumber)
      .set('size', filters.size);
    for (const key of ['action', 'result', 'from', 'until', 'userId'] as const) {
      const value = filters[key];
      if (value) {
        params = params.set(key, value);
      }
    }
    return this.http.get<AuditPage<AuditRecord>>(API.security.audit, { params });
  }
}
