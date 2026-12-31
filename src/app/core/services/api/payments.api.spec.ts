import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { CheckoutApi } from './checkout.api';
import { TradePlatformApi } from './commercial-platform.api';
import { PlatformApi } from './platform.api';

describe('Checkout and platform payment APIs', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates the order with the idempotency key and the amount the user saw', () => {
    TestBed.inject(CheckoutApi).createOrder('PYME', 'Annual', 480, 'key-1').subscribe();
    const request = http.expectOne(API.ordersPlan);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      planCode: 'PYME',
      cycle: 'Annual',
      expectedAmount: 480,
      idempotencyKey: 'key-1',
    });
    request.flush({});
  });

  it('sends the voucher as a form with the accepted terms', () => {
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

  it('closing an attempt always declares there was no charge', () => {
    TestBed.inject(PlatformApi).closeAttempt('o1', 'Revisado en el proveedor').subscribe();
    const request = http.expectOne(`${API.platform.orders}/o1/close-attempt`);
    expect(request.request.body).toEqual({
      reason: 'Revisado en el proveedor',
      confirmsWithoutCharge: true,
    });
    request.flush(true);
  });

  it('the account search does not send empty filters', () => {
    TestBed.inject(PlatformApi)
      .accounts({ text: ' ', status: '', expireInDays: null, pageNumber: 1, size: 20 })
      .subscribe();
    const request = http.expectOne((r) => r.url === `${API.platform.panel}/accounts`);
    expect(request.request.params.keys().sort()).toEqual(['pageNumber', 'size']);
    request.flush({ items: [], total: 0, pageNumber: 1, size: 20 });
  });

  it('editing benefits sends the expected version to avoid overwriting another change', () => {
    TestBed.inject(TradePlatformApi)
      .updateBenefits('PYME', ['Soporte'], 'v1')
      .subscribe();
    const request = http.expectOne(`${API.platform.plans}/PYME/benefits`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ expectedVersion: 'v1', benefits: ['Soporte'] });
    request.flush({});
  });

  it('the Izipay session sends the accepted order terms', () => {
    const terms = { planCode: 'PYME', cycle: 'Monthly', amount: 49 } as never;
    TestBed.inject(CheckoutApi).izipaySession('o1', terms).subscribe();
    const request = http.expectOne(`${API.ordersPlan}/o1/izipay/session`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ acceptsTerms: true, terms });
    request.flush({});
  });
});
