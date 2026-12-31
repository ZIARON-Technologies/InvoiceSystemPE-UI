import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { CheckoutApi } from './checkout.api';
import { TradePlatformApi } from './commercial-platform.api';
import { PlatformApi } from './platform.api';

describe('APIs de contratación y pagos de plataforma', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('crea la orden con la clave de idempotencia y el importe que vio el usuario', () => {
    TestBed.inject(CheckoutApi).createOrder('PYME', 'Annual', 480, 'clave-1').subscribe();
    const request = http.expectOne(API.ordersPlan);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      planCode: 'PYME',
      cycle: 'Annual',
      expectedAmount: 480,
      idempotencyKey: 'clave-1',
    });
    request.flush({});
  });

  it('envía la constancia como formulario con las condiciones aceptadas', () => {
    const file = new File(['x'], 'constancia.png', { type: 'image/png' });
    const terms = { orderId: 'o1' } as never;
    TestBed.inject(CheckoutApi).sendVoucher('o1', file, 'd1', terms).subscribe();
    const request = http.expectOne(`${API.ordersPlan}/o1/voucher`);
    const data = request.request.body as FormData;
    expect(data.get('file')).toBeInstanceOf(File);
    expect(data.get('acceptsTerms')).toBe('true');
    expect(data.get('destinationId')).toBe('d1');
    expect(JSON.parse(data.get('termsJson') as string)).toEqual({ orderId: 'o1' });
    request.flush({});
  });

  it('cerrar un intento siempre declara que no hubo cobro', () => {
    TestBed.inject(PlatformApi).closeAttempt('o1', 'Revisado en el proveedor').subscribe();
    const request = http.expectOne(`${API.platform.orders}/o1/close-attempt`);
    expect(request.request.body).toEqual({
      reason: 'Revisado en el proveedor',
      confirmsWithoutCharge: true,
    });
    request.flush(true);
  });

  it('la búsqueda de cuentas no envía filtros vacíos', () => {
    TestBed.inject(PlatformApi)
      .accounts({ text: ' ', status: '', expireInDays: null, pageNumber: 1, size: 20 })
      .subscribe();
    const request = http.expectOne((r) => r.url === `${API.platform.panel}/accounts`);
    expect(request.request.params.keys().sort()).toEqual(['pageNumber', 'size']);
    request.flush({ items: [], total: 0, pageNumber: 1, size: 20 });
  });

  it('editar beneficios manda la versión esperada para no pisar otro cambio', () => {
    TestBed.inject(TradePlatformApi)
      .updateBenefits('PYME', ['Soporte'], 'v1')
      .subscribe();
    const request = http.expectOne(`${API.platform.plans}/PYME/benefits`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ expectedVersion: 'v1', benefits: ['Soporte'] });
    request.flush({});
  });

  it('la sesión de Izipay manda las condiciones aceptadas de la orden', () => {
    const terms = { planCode: 'PYME', cycle: 'Monthly', amount: 49 } as never;
    TestBed.inject(CheckoutApi).izipaySession('o1', terms).subscribe();
    const request = http.expectOne(`${API.ordersPlan}/o1/izipay/session`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ acceptsTerms: true, terms });
    request.flush({});
  });
});
