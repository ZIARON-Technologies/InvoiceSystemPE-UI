import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { SesionIzipay } from '../api/contratacion.api';

/** Datos del pagador que pide el formulario de Izipay (los de la empresa y del usuario). */
export interface PagadorIzipay {
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string;
  direccion: string;
  distrito: string;
  departamento: string;
  ruc: string;
}

/** Respuesta del formulario. Solo informa lo que vio el navegador: el pago lo confirma la API. */
export interface RespuestaIzipay {
  code?: string;
  message?: string;
  messageUser?: string;
}

interface InstanciaIzipay {
  LoadForm(opciones: {
    authorization: string;
    keyRSA: string;
    callbackResponse: (respuesta: RespuestaIzipay) => void;
  }): void;
}

type ConstructorIzipay = new (opciones: { config: unknown }) => InstanciaIzipay;

/**
 * Formulario de pago de Izipay (tarjeta y, si el contrato lo incluye, Yape). El SDK oficial se carga desde Izipay solo
 * al pagar: es la única excepción a "todo se empaqueta" (la CSP permite su dominio, `docs/SEGURIDAD.md`). Los datos de
 * la tarjeta los escribe el cliente en el formulario de Izipay y nunca pasan por la app. La respuesta del formulario no
 * activa nada: el plan se aplica cuando la API recibe la notificación firmada de Izipay.
 */
@Injectable({ providedIn: 'root' })
export class IzipayService {
  private readonly documento = inject(DOCUMENT);
  private carga: Promise<ConstructorIzipay> | null = null;

  /** Abre el formulario de pago; se resuelve con la respuesta del formulario (o falla si no se pudo abrir). */
  async pagar(sesion: SesionIzipay, pagador: PagadorIzipay): Promise<RespuestaIzipay> {
    const Izipay = await this.cargarSdk();
    if (!sesion.claveRsa) {
      throw new Error('Falta la clave pública de Izipay en la configuración.');
    }
    const checkout = new Izipay({
      config: {
        transactionId: sesion.transaccion,
        action: 'pay',
        merchantCode: sesion.codigoComercio,
        order: {
          orderNumber: sesion.numeroOrden,
          currency: sesion.moneda,
          amount: sesion.importe.toFixed(2),
          processType: 'AT',
          merchantBuyerId: pagador.ruc,
          dateTimeTransaction: `${Date.now()}000`,
        },
        billing: {
          firstName: pagador.nombres,
          lastName: pagador.apellidos,
          email: pagador.correo,
          phoneNumber: pagador.telefono,
          street: pagador.direccion,
          city: pagador.distrito,
          state: pagador.departamento,
          country: 'PE',
          postalCode: '00000',
          documentType: 'RUC',
          document: pagador.ruc,
        },
        render: { typeForm: 'pop-up' },
        urlIPN: sesion.urlNotificacion ?? undefined,
        appearance: { language: 'ESP' },
      },
    });
    return new Promise<RespuestaIzipay>((resolver, rechazar) => {
      try {
        checkout.LoadForm({
          authorization: sesion.token,
          keyRSA: sesion.claveRsa!,
          callbackResponse: (respuesta) => resolver(respuesta ?? {}),
        });
      } catch (error) {
        rechazar(error);
      }
    });
  }

  /** Carga el SDK una sola vez por pestaña. */
  private cargarSdk(): Promise<ConstructorIzipay> {
    const ventana = this.documento.defaultView as (Window & { Izipay?: ConstructorIzipay }) | null;
    if (ventana?.Izipay) {
      return Promise.resolve(ventana.Izipay);
    }
    this.carga ??= new Promise<ConstructorIzipay>((resolver, rechazar) => {
      const script = this.documento.createElement('script');
      script.src = environment.izipaySdkUrl;
      script.async = true;
      script.onload = () =>
        ventana?.Izipay
          ? resolver(ventana.Izipay)
          : rechazar(new Error('El formulario de pago no se pudo iniciar.'));
      script.onerror = () => {
        this.carga = null;
        script.remove();
        rechazar(new Error('No pudimos abrir el formulario de pago. Revisa tu conexión.'));
      };
      this.documento.head.appendChild(script);
    });
    return this.carga;
  }
}
