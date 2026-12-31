import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Resumen de una clave de API, sin exponer nunca su valor completo. */
export interface ApiKey {
  publicId: string;
  name: string;
  prefix: string;
  environment: 'Test' | 'Production';
  expires: string | null;
  lastUsedAt: string | null;
  revoked: boolean;
  createdAt: string;
}

/** Clave creada: el valor solo se muestra en esta respuesta. */
export interface CreatedApiKey {
  apiKey: ApiKey;
  key: string;
}

/** Operaciones de las API keys de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class ApiKeysApi {
  private readonly http = inject(HttpClient);

  /** Lista las claves registradas sin revelar sus secretos. */
  list(): Observable<ApiKey[]> {
    return this.http.get<ApiKey[]>(API.apiKeys);
  }

  /** Crea una clave y devuelve su valor únicamente una vez. */
  create(data: {
    name: string;
    environment: 'Test' | 'Production';
    expires: string | null;
  }): Observable<CreatedApiKey> {
    return this.http.post<CreatedApiKey>(API.apiKeys, data);
  }

  /** Revoca una clave para impedir cualquier uso posterior. */
  revoke(id: string): Observable<ApiKey> {
    return this.http.post<ApiKey>(`${API.apiKeys}/${id}/revoke`, {});
  }
}
