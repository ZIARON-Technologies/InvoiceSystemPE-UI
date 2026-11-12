import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { PERMISOS } from '../../../../core/models/permisos';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import {
  ESTADOS_SUNAT_EJEMPLO,
  KPIS_EJEMPLO,
  ULTIMOS_COMPROBANTES_EJEMPLO,
  VENTAS_SEMANA_EJEMPLO,
} from '../../dashboard.mock';

/** Panel principal. Por ahora con DATOS DE EJEMPLO (dashboard.mock.ts) para revisar el diseño. */
@Component({
  selector: 'app-dashboard',
  imports: [DecimalPipe, RouterLink, IconComponent],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  protected readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  protected readonly permisos = PERMISOS;

  protected puede(permiso: string): boolean {
    return this.auth.tienePermiso(permiso);
  }

  protected readonly saludo = saludoSegunHora(new Date().getHours());
  protected readonly kpis = KPIS_EJEMPLO;
  protected readonly estados = ESTADOS_SUNAT_EJEMPLO;
  protected readonly comprobantes = ULTIMOS_COMPROBANTES_EJEMPLO;

  protected readonly semana = computed(() => {
    const maximo = Math.max(...VENTAS_SEMANA_EJEMPLO.map((d) => d.total));
    return VENTAS_SEMANA_EJEMPLO.map((d) => ({ ...d, alto: Math.round((d.total / maximo) * 100) }));
  });

  protected readonly totalSemana = VENTAS_SEMANA_EJEMPLO.reduce((suma, d) => suma + d.total, 0);
}

/** "Buenos días", "Buenas tardes" o "Buenas noches" según la hora local. */
export function saludoSegunHora(hora: number): string {
  if (hora >= 5 && hora < 12) {
    return 'Buenos días';
  }
  return hora >= 12 && hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}
