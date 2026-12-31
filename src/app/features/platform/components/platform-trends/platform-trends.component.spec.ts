import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../../core/config/api.config';
import { PlatformMonthlyTrend } from '../../../../core/services/api/platform.api';
import { PlatformTrendsComponent } from './platform-trends.component';

const month = (m: number, charged: number): PlatformMonthlyTrend => ({
  year: 2026,
  month: m,
  newAccounts: m,
  firstSubscriptions: 1,
  expiredWithoutRenew: 0,
  appliedPeriods: 1,
  periodAmount: 39,
  gatewayCharged: charged,
});

describe('TendenciasPlataformaComponent', () => {
  it('dibuja un gráfico por indicador con una columna por mes y la tabla de respaldo', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PlatformTrendsComponent);
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url === `${API.platform.panel}/trends`)
      .flush([month(10, 0), month(11, 78), month(12, 1234.5)]);
    await fixture.whenStable();
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    expect(html.querySelectorAll('figure')).toHaveLength(4);
    expect(html.querySelectorAll('figure [role=listitem]')).toHaveLength(12);
    expect(html.querySelectorAll('tbody tr')).toHaveLength(3);
    const charged = html.querySelectorAll('figure')[3];
    expect(charged.textContent).toContain('S/ 1,234.50');
    expect(charged.querySelector('[role=listitem]')?.getAttribute('aria-label')).toBe(
      'oct 26: S/ 0.00',
    );
    http.verify();
  });
});
