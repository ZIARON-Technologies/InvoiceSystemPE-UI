import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { ReporteErroresService } from './reporte-errores.service';

describe('ReporteErroresService', () => {
  let servicio: ReporteErroresService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ReporteErroresService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reporta un error una sola vez, sin parámetros de la URL', () => {
    servicio.reportar(new Error('Falló algo'));
    servicio.reportar(new Error('Falló algo'));

    const solicitud = http.expectOne(API.erroresCliente);
    expect(solicitud.request.method).toBe('POST');
    expect(solicitud.request.body.tipo).toBe('error');
    expect(solicitud.request.body.mensaje).toBe('Falló algo');
    expect(solicitud.request.body.ruta).not.toContain('?');
    solicitud.flush(null, { status: 202, statusText: 'Accepted' });
  });

  it('no reporta errores HTTP ni falla si el reporte no llega', () => {
    servicio.reportar(new HttpErrorResponse({ status: 500 }));
    http.expectNone(API.erroresCliente);

    servicio.reportar({ rejection: new Error('Promesa rechazada') });
    const solicitud = http.expectOne(API.erroresCliente);
    expect(solicitud.request.body.tipo).toBe('promesa');
    solicitud.flush(null, { status: 503, statusText: 'Service Unavailable' });
  });
});
