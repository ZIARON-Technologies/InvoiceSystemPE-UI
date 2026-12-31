import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { WebhookData, WebhookDeliveryItem, WebhookEvent, Webhook } from '../../models/webhook.model';

/**
 * Webhooks de la empresa activa (`api/webhooks`). Crear, editar, regenerar el secreto y eliminar son acciones
 * críticas: la API pide confirmar la contraseña (lo resuelve `authInterceptor`).
 */
@Injectable({ providedIn: 'root' })
export class WebhooksApi {
  private readonly http = inject(HttpClient);

  list(): Observable<Webhook[]> {
    return this.http.get<Webhook[]>(API.webhooks);
  }

  events(): Observable<WebhookEvent[]> {
    return this.http.get<WebhookEvent[]>(`${API.webhooks}/events`);
  }

  deliveries(publicId: string): Observable<WebhookDeliveryItem[]> {
    return this.http.get<WebhookDeliveryItem[]>(`${API.webhooks}/${publicId}/deliveries`);
  }

  create(data: WebhookData): Observable<Webhook> {
    return this.http.post<Webhook>(API.webhooks, data);
  }

  update(publicId: string, data: WebhookData): Observable<Webhook> {
    return this.http.put<Webhook>(`${API.webhooks}/${publicId}`, data);
  }

  regenerateSecret(publicId: string): Observable<Webhook> {
    return this.http.post<Webhook>(`${API.webhooks}/${publicId}/regenerate-secret`, null);
  }

  remove(publicId: string): Observable<void> {
    return this.http.delete<void>(`${API.webhooks}/${publicId}`);
  }
}
