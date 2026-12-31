import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { IzipaySession } from '../api/checkout.api';

import { tx } from '../../i18n/tx';
/** Datos del pagador que pide el formulario de Izipay (los de la empresa y del usuario). */
export interface IzipayPayer {
  names: string;
  surnames: string;
  email: string;
  phone: string;
  address: string;
  district: string;
  department: string;
  ruc: string;
}

/** Respuesta del formulario. Solo informa lo que vio el navegador: el pago lo confirma la API. */
export interface IzipayResponse {
  code?: string;
  message?: string;
  messageUser?: string;
}

interface IzipayInstance {
  LoadForm(options: {
    authorization: string;
    keyRSA: string;
    callbackResponse: (response: IzipayResponse) => void;
  }): void;
}

type ConstructorIzipay = new (options: { config: unknown }) => IzipayInstance;

/**
 * Formulario de pago de Izipay (tarjeta y, si el contrato lo incluye, Yape). El SDK oficial se carga desde Izipay solo
 * al pagar: es la única excepción a "todo se empaqueta" (la CSP permite su dominio, `docs/SEGURIDAD.md`). Los datos de
 * la tarjeta los escribe el cliente en el formulario de Izipay y nunca pasan por la app. La respuesta del formulario no
 * activa nada: el plan se aplica cuando la API recibe la notificación firmada de Izipay.
 */
@Injectable({ providedIn: 'root' })
export class IzipayService {
  private readonly document = inject(DOCUMENT);
  private load: Promise<ConstructorIzipay> | null = null;

  /** Abre el formulario de pago; se resuelve con la respuesta del formulario (o falla si no se pudo abrir). */
  async pay(session: IzipaySession, payer: IzipayPayer): Promise<IzipayResponse> {
    const Izipay = await this.loadSdk();
    if (!session.rsaKey) {
      throw new Error(tx('core.izipayPublicKeyMissingFrom'));
    }
    const checkout = new Izipay({
      config: {
        transactionId: session.transaction,
        action: 'pay',
        merchantCode: session.merchantCode,
        order: {
          orderNumber: session.orderNumber,
          currency: session.currency,
          amount: session.amount.toFixed(2),
          processType: 'AT',
          merchantBuyerId: payer.ruc,
          dateTimeTransaction: `${Date.now()}000`,
        },
        billing: {
          firstName: payer.names,
          lastName: payer.surnames,
          email: payer.email,
          phoneNumber: payer.phone,
          street: payer.address,
          city: payer.district,
          state: payer.department,
          country: 'PE',
          postalCode: '00000',
          documentType: 'RUC',
          document: payer.ruc,
        },
        render: { typeForm: 'pop-up' },
        urlIPN: session.notificationUrl ?? undefined,
        appearance: { language: 'ESP' },
      },
    });
    return new Promise<IzipayResponse>((resolve, reject) => {
      try {
        checkout.LoadForm({
          authorization: session.token,
          keyRSA: session.rsaKey!,
          callbackResponse: (response) => resolve(response ?? {}),
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /** Carga el SDK una sola vez por pestaña. */
  private loadSdk(): Promise<ConstructorIzipay> {
    const window = this.document.defaultView as (Window & { Izipay?: ConstructorIzipay }) | null;
    if (window?.Izipay) {
      return Promise.resolve(window.Izipay);
    }
    this.load ??= new Promise<ConstructorIzipay>((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = environment.izipaySdkUrl;
      script.async = true;
      script.onload = () =>
        window?.Izipay
          ? resolve(window.Izipay)
          : reject(new Error(tx('core.paymentFormCouldNotStarted')));
      script.onerror = () => {
        this.load = null;
        script.remove();
        reject(new Error(tx('core.weCouldNotOpenPayment')));
      };
      this.document.head.appendChild(script);
    });
    return this.load;
  }
}
