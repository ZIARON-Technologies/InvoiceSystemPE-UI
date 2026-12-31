import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { CertificateApi, CompanyCredential } from '../../../../core/services/api/certificate.api';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { AccountSecurityComponent } from '../../../my-profile/components/account-security/account-security.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/**
 * Guía de puesta en marcha de la empresa activa. No guarda estado artificial: cada paso se obtiene
 * de los datos reales y sigue siendo accesible desde Configuración cuando el usuario lo necesite.
 */
@Component({
  selector: 'app-guided-settings',
  imports: [TxPipe, RouterLink, IconComponent, AccountSecurityComponent],
  templateUrl: './guided-settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidedSettingsComponent {
  private readonly companiesApi = inject(CompaniesApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificateApi = inject(CertificateApi);

  protected readonly loading = signal(true);
  protected readonly listCompany = signal(false);
  protected readonly listSeries = signal(false);
  protected readonly readyCertificate = signal(false);
  protected readonly nameCompany = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly readyForIssue = computed(
    () => this.listCompany() && this.listSeries() && this.readyCertificate(),
  );

  constructor() {
    this.load();
  }

  protected reload(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      company: this.companiesApi.getCurrent(),
      series: this.seriesApi.list().pipe(catchError(() => of([]))),
      credential: this.certificateApi
        .get()
        .pipe(catchError(() => of<CompanyCredential | null>(null))),
    }).subscribe({
      next: ({ company, series, credential }) => {
        this.nameCompany.set(company.legalName);
        this.listCompany.set(true);
        this.listSeries.set(series.some((series) => series.active));
        this.readyCertificate.set(credential?.configured ?? false);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(tx('companies.weCouldNotCheckCompany'));
        this.loading.set(false);
      },
    });
  }
}
