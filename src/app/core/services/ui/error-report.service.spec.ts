import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { ErrorReportService } from './error-report.service';

describe('ReporteErroresService', () => {
  let service: ErrorReportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ErrorReportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reporta un error una sola vez, sin parámetros de la URL', () => {
    service.report(new Error('Falló algo'));
    service.report(new Error('Falló algo'));

    const request = http.expectOne(API.customerErrors);
    expect(request.request.method).toBe('POST');
    expect(request.request.body.type).toBe('error');
    expect(request.request.body.message).toBe('Falló algo');
    expect(request.request.body.path).not.toContain('?');
    request.flush(null, { status: 202, statusText: 'Accepted' });
  });

  it('no reporta errores HTTP ni falla si el reporte no llega', () => {
    service.report(new HttpErrorResponse({ status: 500 }));
    http.expectNone(API.customerErrors);

    service.report({ rejection: new Error('Promesa rechazada') });
    const request = http.expectOne(API.customerErrors);
    expect(request.request.body.type).toBe('promise');
    request.flush(null, { status: 503, statusText: 'Service Unavailable' });
  });
});
