import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { ComprobantesApi } from './comprobantes.api';
import { ContratacionApi, CotizacionPropuestaInmediata } from './contratacion.api';
import { PlataformaApi } from './plataforma.api';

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
    const api = TestBed.inject(ComprobantesApi);
    api.ultimaVenta('20100070970').subscribe();
    api.itemsFrecuentes('USD').subscribe();
    const venta = http.expectOne(
      (r) =>
        r.url === `${API.comprobantes}/ultima-venta` &&
        r.params.get('clienteNumeroDocumento') === '20100070970',
    );
    const frecuentes = http.expectOne(
      (r) => r.url === `${API.comprobantes}/items-frecuentes` && r.params.get('moneda') === 'USD',
    );
    venta.flush(null);
    frecuentes.flush([]);
  });

  it('la mejora inmediata envía el cálculo confirmado con su clave y la aceptación', () => {
    const cotizacion: CotizacionPropuestaInmediata = {
      propuestaId: 'p1',
      consultadoEl: '2027-01-15T14:00:00Z',
      finPeriodo: '2027-02-01T05:00:00Z',
      precioCiclo: 120,
      creditoNoConsumido: 20,
      costoProporcional: 70,
      importeReferencial: 50,
    };
    TestBed.inject(ContratacionApi).crearOrdenPropuestaInmediata(cotizacion, 'clave-1').subscribe();
    const solicitud = http.expectOne(`${API.planPersonalizado}/propuestas/ordenes-inmediatas`);
    expect(solicitud.request.body).toEqual({
      claveIdempotencia: 'clave-1',
      acepta: true,
      cotizacion,
    });
    solicitud.flush({});
  });

  it('aplicar sin cobro una propuesta declara la aceptación', () => {
    TestBed.inject(ContratacionApi).aplicarPropuestaSinCobro('o1').subscribe();
    const solicitud = http.expectOne(`${API.planPersonalizado}/ordenes/o1/aplicar-gratis`);
    expect(solicitud.request.body).toEqual({ acepta: true });
    solicitud.flush({});
  });

  it('la búsqueda por correo lo envía en el cuerpo, nunca en la URL', () => {
    TestBed.inject(PlataformaApi).buscarUsuarioPlataforma('ana@andina.pe').subscribe();
    const solicitud = http.expectOne(`${API.plataforma.permisos}/usuarios/buscar`);
    expect(solicitud.request.method).toBe('POST');
    expect(solicitud.request.urlWithParams).not.toContain('ana@andina.pe');
    expect(solicitud.request.body).toEqual({ correo: 'ana@andina.pe' });
    solicitud.flush({});
  });

  it('rehabilitar períodos envía el motivo y las tendencias piden los meses', () => {
    const api = TestBed.inject(PlataformaApi);
    api.rehabilitarPeriodos('c1', 'Disputa resuelta').subscribe();
    api.tendencias(6).subscribe();
    const rehabilitar = http.expectOne(`${API.plataforma.panel}/cuentas/c1/rehabilitar`);
    expect(rehabilitar.request.body).toEqual({ motivo: 'Disputa resuelta' });
    const tendencias = http.expectOne(
      (r) => r.url === `${API.plataforma.panel}/tendencias` && r.params.get('meses') === '6',
    );
    rehabilitar.flush(1);
    tendencias.flush([]);
  });
});
