import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../../core/config/api.config';
import { TendenciaMensualPlataforma } from '../../../../core/services/api/plataforma.api';
import { TendenciasPlataformaComponent } from './tendencias-plataforma.component';

const mes = (m: number, cobrado: number): TendenciaMensualPlataforma => ({
  anio: 2026,
  mes: m,
  cuentasNuevas: m,
  primerasContrataciones: 1,
  vencidasSinRenovar: 0,
  periodosAplicados: 1,
  importePeriodos: 39,
  cobradoPasarela: cobrado,
});

describe('TendenciasPlataformaComponent', () => {
  it('dibuja un gráfico por indicador con una columna por mes y la tabla de respaldo', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TendenciasPlataformaComponent);
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url === `${API.plataforma.panel}/tendencias`)
      .flush([mes(10, 0), mes(11, 78), mes(12, 1234.5)]);
    await fixture.whenStable();
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    expect(html.querySelectorAll('figure')).toHaveLength(4);
    expect(html.querySelectorAll('figure [role=listitem]')).toHaveLength(12);
    expect(html.querySelectorAll('tbody tr')).toHaveLength(3);
    const cobrado = html.querySelectorAll('figure')[3];
    expect(cobrado.textContent).toContain('S/ 1,234.50');
    expect(cobrado.querySelector('[role=listitem]')?.getAttribute('aria-label')).toBe(
      'oct 26: S/ 0.00',
    );
    http.verify();
  });
});
