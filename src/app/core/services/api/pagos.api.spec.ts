import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { ContratacionApi } from './contratacion.api';
import { PlataformaApi } from './plataforma.api';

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
    TestBed.inject(ContratacionApi).crearOrden('PYME', 'Anual', 480, 'clave-1').subscribe();
    const solicitud = http.expectOne(API.planOrdenes);
    expect(solicitud.request.method).toBe('POST');
    expect(solicitud.request.body).toEqual({
      codigoPlan: 'PYME',
      ciclo: 'Anual',
      importeEsperado: 480,
      claveIdempotencia: 'clave-1',
    });
    solicitud.flush({});
  });

  it('envía la constancia como formulario con las condiciones aceptadas', () => {
    const archivo = new File(['x'], 'constancia.png', { type: 'image/png' });
    const condiciones = { ordenId: 'o1' } as never;
    TestBed.inject(ContratacionApi).enviarVoucher('o1', archivo, 'd1', condiciones).subscribe();
    const solicitud = http.expectOne(`${API.planOrdenes}/o1/voucher`);
    const datos = solicitud.request.body as FormData;
    expect(datos.get('archivo')).toBeInstanceOf(File);
    expect(datos.get('aceptaCondiciones')).toBe('true');
    expect(datos.get('destinoId')).toBe('d1');
    expect(JSON.parse(datos.get('condicionesJson') as string)).toEqual({ ordenId: 'o1' });
    solicitud.flush({});
  });

  it('cerrar un intento siempre declara que no hubo cobro', () => {
    TestBed.inject(PlataformaApi).cerrarIntento('o1', 'Revisado en el proveedor').subscribe();
    const solicitud = http.expectOne(`${API.plataforma.ordenes}/o1/cerrar-intento`);
    expect(solicitud.request.body).toEqual({
      motivo: 'Revisado en el proveedor',
      confirmaSinCobro: true,
    });
    solicitud.flush(true);
  });
});
