import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PlanDisponible, SuscripcionApi } from '../../../../core/services/api/suscripcion.api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Presentación pública del producto, separada del panel autenticado. */
@Component({
  selector: 'app-landing-facturacion',
  imports: [RouterLink, IconComponent, DecimalPipe],
  templateUrl: './landing-facturacion.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingFacturacionComponent {
  private readonly suscripciones = inject(SuscripcionApi);

  /** Planes activos del catálogo público; si aún no carga, la landing sigue siendo utilizable. */
  protected readonly planes = signal<PlanDisponible[]>([]);

  constructor() {
    this.suscripciones.listarPlanes().subscribe({ next: (planes) => this.planes.set(planes) });
  }
}
