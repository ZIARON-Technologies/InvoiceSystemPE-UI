import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../../config/api.config';

export interface ApiKey { idPublico: string; nombre: string; prefijo: string; ambiente: 'Prueba' | 'Produccion'; expira: string | null; ultimoUso: string | null; revocada: boolean; creadoEl: string; }
export interface ApiKeyCreada { apiKey: ApiKey; clave: string; }
@Injectable({ providedIn: 'root' })
export class ApiKeysApi {
  private readonly http = inject(HttpClient);
  listar(): Observable<ApiKey[]> { return this.http.get<ApiKey[]>(API.apiKeys); }
  crear(datos: { nombre: string; ambiente: 'Prueba' | 'Produccion'; expira: string | null }): Observable<ApiKeyCreada> { return this.http.post<ApiKeyCreada>(API.apiKeys, datos); }
  revocar(id: string): Observable<ApiKey> { return this.http.post<ApiKey>(`${API.apiKeys}/${id}/revocar`, {}); }
}
