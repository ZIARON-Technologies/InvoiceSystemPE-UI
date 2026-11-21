/** Destino de eventos (webhook) de la empresa activa. El secreto solo llega al crearlo o regenerarlo. */
export interface Webhook {
  idPublico: string;
  url: string;
  eventos: string[];
  activo: boolean;
  ultimaEntregaEl: string | null;
  secreto: string | null;
}

export interface DatosWebhook {
  url: string;
  eventos: string[];
  activo: boolean;
}

/** Evento al que se puede suscribir (la lista la da la API: `GET api/webhooks/eventos`). */
export interface EventoWebhook {
  codigo: string;
  descripcion: string;
}

export type EstadoEntregaWebhook = 'Pendiente' | 'Entregada' | 'Reintentando' | 'Fallida';

export interface EntregaWebhook {
  idPublico: string;
  evento: string;
  idEvento: string;
  estado: EstadoEntregaWebhook;
  intentos: number;
  codigoRespuesta: number | null;
  entregadaEl: string | null;
  proximoIntento: string | null;
}

/** Texto y color de cada estado de entrega. */
export const VISTA_ENTREGA: Record<
  EstadoEntregaWebhook,
  { texto: string; clase: 'is-ok' | 'is-info' | 'is-warn' | 'is-err' }
> = {
  Pendiente: { texto: 'Pendiente', clase: 'is-info' },
  Entregada: { texto: 'Entregada', clase: 'is-ok' },
  Reintentando: { texto: 'Reintentando', clase: 'is-warn' },
  Fallida: { texto: 'Fallida', clase: 'is-err' },
};
