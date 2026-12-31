import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { DocumentsApi } from './documents.api';
import { CheckoutApi, ImmediateProposalQuote } from './checkout.api';
import { PlatformApi } from './platform.api';

describe('APIs de atajos de emisión, planes a medida y plataforma', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide la última venta del cliente y los ítems frecuentes de la moneda', () => {
    const api = TestBed.inject(DocumentsApi);
    api.lastSale('20100070970').subscribe();
    api.frequentItems('USD').subscribe();
    const sale = http.expectOne(
      (r) =>
        r.url === `${API.documents}/last-sale` &&
        r.params.get('customerDocumentNumber') === '20100070970',
    );
    const frequent = http.expectOne(
      (r) => r.url === `${API.documents}/frequent-items` && r.params.get('currency') === 'USD',
    );
    sale.flush(null);
    frequent.flush([]);
  });

  it('la mejora inmediata envía el cálculo confirmado con su clave y la aceptación', () => {
    const quote: ImmediateProposalQuote = {
      proposalId: 'p1',
      queriedAt: '2027-01-15T14:00:00Z',
      periodEnd: '2027-02-01T05:00:00Z',
      cyclePrice: 120,
      consumedNotCredit: 20,
      proportionalCost: 70,
      referentialAmount: 50,
    };
    TestBed.inject(CheckoutApi).createImmediateProposalOrder(quote, 'clave-1').subscribe();
    const request = http.expectOne(`${API.customPlan}/proposals/immediate-orders`);
    expect(request.request.body).toEqual({
      idempotencyKey: 'clave-1',
      accepts: true,
      quote,
    });
    request.flush({});
  });

  it('aplicar sin cobro una propuesta declara la aceptación', () => {
    TestBed.inject(CheckoutApi).applyProposalWithoutCharge('o1').subscribe();
    const request = http.expectOne(`${API.customPlan}/orders/o1/apply-free`);
    expect(request.request.body).toEqual({ accepts: true });
    request.flush({});
  });

  it('la búsqueda por correo lo envía en el cuerpo, nunca en la URL', () => {
    TestBed.inject(PlatformApi).searchPlatformUser('ana@andina.pe').subscribe();
    const request = http.expectOne(`${API.platform.permissions}/users/search`);
    expect(request.request.method).toBe('POST');
    expect(request.request.urlWithParams).not.toContain('ana@andina.pe');
    expect(request.request.body).toEqual({ email: 'ana@andina.pe' });
    request.flush({});
  });

  it('rehabilitar períodos envía el motivo y las tendencias piden los meses', () => {
    const api = TestBed.inject(PlatformApi);
    api.reinstatePeriods('c1', 'Disputa resuelta').subscribe();
    api.trends(6).subscribe();
    const reinstate = http.expectOne(`${API.platform.panel}/accounts/c1/reinstate`);
    expect(reinstate.request.body).toEqual({ reason: 'Disputa resuelta' });
    const trends = http.expectOne(
      (r) => r.url === `${API.platform.panel}/trends` && r.params.get('months') === '6',
    );
    reinstate.flush(1);
    trends.flush([]);
  });
});
