import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { DatosWebhook, EntregaWebhook, EventoWebhook, Webhook } from '../../models/webhook.model';

/**
 * Webhooks de la empresa activa (`api/webhooks`). Crear, editar, regenerar el secreto y eliminar son acciones
 * críticas: la API pide confirmar la contraseña (lo resuelve `authInterceptor`).
 */
@Injectable({ providedIn: 'root' })
export class WebhooksApi {
  private readonly http = inject(HttpClient);

  listar(): Observable<Webhook[]> {
    return this.http.get<Webhook[]>(API.webhooks);
  }

  eventos(): Observable<EventoWebhook[]> {
    return this.http.get<EventoWebhook[]>(`${API.webhooks}/eventos`);
  }

  entregas(idPublico: string): Observable<EntregaWebhook[]> {
    return this.http.get<EntregaWebhook[]>(`${API.webhooks}/${idPublico}/entregas`);
  }

  crear(datos: DatosWebhook): Observable<Webhook> {
    return this.http.post<Webhook>(API.webhooks, datos);
  }

  actualizar(idPublico: string, datos: DatosWebhook): Observable<Webhook> {
    return this.http.put<Webhook>(`${API.webhooks}/${idPublico}`, datos);
  }

  regenerarSecreto(idPublico: string): Observable<Webhook> {
    return this.http.post<Webhook>(`${API.webhooks}/${idPublico}/regenerar-secreto`, null);
  }

  eliminar(idPublico: string): Observable<void> {
    return this.http.delete<void>(`${API.webhooks}/${idPublico}`);
  }
}
