import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { DatosSerie, Serie, TipoSerie } from '../../models/serie.model';

@Injectable({ providedIn: 'root' })
export class SeriesApi {
  private readonly http = inject(HttpClient);

  listar(tipoDocumento?: string): Observable<Serie[]> {
    return this.http.get<Serie[]>(API.series, { params: tipoDocumento ? { tipoDocumento } : {} });
  }

  tiposDocumento(): Observable<TipoSerie[]> {
    return this.http.get<TipoSerie[]>(API.seriesTiposDocumento);
  }

  crear(datos: DatosSerie): Observable<Serie> {
    return this.http.post<Serie>(API.series, datos);
  }

  cambiarEstado(serie: Serie, activo: boolean): Observable<Serie> {
    return this.http.put<Serie>(`${API.series}/${serie.tipoDocumento}/${serie.codigo}/estado`, {
      activo,
    });
  }
}
