import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { DocumentSeriesData, Series, TypeSeries } from '../../models/series.model';

@Injectable({ providedIn: 'root' })
export class SeriesApi {
  private readonly http = inject(HttpClient);

  list(documentType?: string): Observable<Series[]> {
    return this.http.get<Series[]>(API.series, { params: documentType ? { documentType } : {} });
  }

  documentTypes(): Observable<TypeSeries[]> {
    return this.http.get<TypeSeries[]>(API.documentTypeSeries);
  }

  create(data: DocumentSeriesData): Observable<Series> {
    return this.http.post<Series>(API.series, data);
  }

  changeStatus(series: Series, active: boolean): Observable<Series> {
    return this.http.put<Series>(`${API.series}/${series.documentType}/${series.code}/status`, {
      active,
    });
  }
}
