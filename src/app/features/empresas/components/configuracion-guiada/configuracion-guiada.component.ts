import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { CertificadoApi, CredencialEmpresa } from '../../../../core/services/api/certificado.api';
import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { SeguridadCuentaComponent } from '../../../perfil/components/seguridad-cuenta/seguridad-cuenta.component';

/**
 * Guía de puesta en marcha de la empresa activa. No guarda estado artificial: cada paso se obtiene
 * de los datos reales y sigue siendo accesible desde Configuración cuando el usuario lo necesite.
 */
@Component({
  selector: 'app-configuracion-guiada',
  imports: [RouterLink, IconComponent, SeguridadCuentaComponent],
  templateUrl: './configuracion-guiada.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfiguracionGuiadaComponent {
  private readonly empresasApi = inject(EmpresasApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificadoApi = inject(CertificadoApi);

  protected readonly cargando = signal(true);
  protected readonly empresaLista = signal(false);
  protected readonly seriesListas = signal(false);
  protected readonly certificadoListo = signal(false);
  protected readonly empresaNombre = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly listoParaEmitir = computed(
    () => this.empresaLista() && this.seriesListas() && this.certificadoListo(),
  );

  constructor() {
    this.cargar();
  }

  protected recargar(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    forkJoin({
      empresa: this.empresasApi.obtenerActual(),
      series: this.seriesApi.listar().pipe(catchError(() => of([]))),
      credencial: this.certificadoApi
        .obtener()
        .pipe(catchError(() => of<CredencialEmpresa | null>(null))),
    }).subscribe({
      next: ({ empresa, series, credencial }) => {
        this.empresaNombre.set(empresa.razonSocial);
        this.empresaLista.set(true);
        this.seriesListas.set(series.some((serie) => serie.activo));
        this.certificadoListo.set(credencial?.configurada ?? false);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No pudimos revisar la configuración de tu empresa. Inténtalo nuevamente.');
        this.cargando.set(false);
      },
    });
  }
}
