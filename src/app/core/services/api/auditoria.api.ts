import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { FiltrosAuditoria, PaginaAuditoria, RegistroAuditoria } from '../../models/auditoria.model';

/**
 * Actividad de la empresa activa (permiso seguridad.administrar). La API pide confirmar la identidad y siempre
 * limita la consulta a la empresa de la sesión.
 */
@Injectable({ providedIn: 'root' })
export class AuditoriaApi {
  private readonly http = inject(HttpClient);

  actividad(filtros: FiltrosAuditoria): Observable<PaginaAuditoria<RegistroAuditoria>> {
    let params = new HttpParams()
      .set('numeroPagina', filtros.numeroPagina)
      .set('tamano', filtros.tamano);
    for (const clave of ['accion', 'resultado', 'desde', 'hasta', 'usuarioId'] as const) {
      const valor = filtros[clave];
      if (valor) {
        params = params.set(clave, valor);
      }
    }
    return this.http.get<PaginaAuditoria<RegistroAuditoria>>(API.seguridad.auditoria, { params });
  }
}
