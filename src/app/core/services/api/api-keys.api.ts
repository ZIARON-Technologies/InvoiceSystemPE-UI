import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Resumen de una clave de API, sin exponer nunca su valor completo. */
export interface ApiKey {
  idPublico: string;
  nombre: string;
  prefijo: string;
  ambiente: 'Prueba' | 'Produccion';
  expira: string | null;
  ultimoUso: string | null;
  revocada: boolean;
  creadoEl: string;
}

/** Clave creada: el valor solo se muestra en esta respuesta. */
export interface ApiKeyCreada {
  apiKey: ApiKey;
  clave: string;
}

/** Operaciones de las API keys de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class ApiKeysApi {
  private readonly http = inject(HttpClient);

  /** Lista las claves registradas sin revelar sus secretos. */
  listar(): Observable<ApiKey[]> {
    return this.http.get<ApiKey[]>(API.apiKeys);
  }

  /** Crea una clave y devuelve su valor únicamente una vez. */
  crear(datos: {
    nombre: string;
    ambiente: 'Prueba' | 'Produccion';
    expira: string | null;
  }): Observable<ApiKeyCreada> {
    return this.http.post<ApiKeyCreada>(API.apiKeys, datos);
  }

  /** Revoca una clave para impedir cualquier uso posterior. */
  revocar(id: string): Observable<ApiKey> {
    return this.http.post<ApiKey>(`${API.apiKeys}/${id}/revocar`, {});
  }
}
