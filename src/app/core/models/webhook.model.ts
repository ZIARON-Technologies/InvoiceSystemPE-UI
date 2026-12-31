/** Destino de eventos (webhook) de la empresa activa. El secreto solo llega al crearlo o regenerarlo. */
export interface Webhook {
  publicId: string;
  url: string;
  events: string[];
  active: boolean;
  lastDeliveryAt: string | null;
  secret: string | null;
}

export interface WebhookData {
  url: string;
  events: string[];
  active: boolean;
}

/** Evento al que se puede suscribir (la lista la da la API: `GET api/webhooks/events`). */
export interface WebhookEvent {
  code: string;
  description: string;
}

export type WebhookDeliveryStatus = 'Pending' | 'Delivered' | 'Retrying' | 'Failed';

export interface WebhookDeliveryItem {
  publicId: string;
  event: string;
  eventId: string;
  status: WebhookDeliveryStatus;
  attempts: number;
  responseCode: number | null;
  deliveredAt: string | null;
  nextAttemptAt: string | null;
}

/** Texto y color de cada estado de entrega. */
export const DELIVERY_VIEW: Record<
  WebhookDeliveryStatus,
  { text: string; class: 'is-ok' | 'is-info' | 'is-warn' | 'is-err' }
> = {
  Pending: { text: 'Pending', class: 'is-info' },
  Delivered: { text: 'Delivered', class: 'is-ok' },
  Retrying: { text: 'Retrying', class: 'is-warn' },
  Failed: { text: 'Failed', class: 'is-err' },
};
