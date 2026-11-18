import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import {
  EstadoPlan,
  PlanDisponible,
  SuscripcionApi,
} from '../../../../core/services/api/suscripcion.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Estado claro del plan vigente y del consumo de la cuenta. */
@Component({
  selector: 'app-plan',
  imports: [DecimalPipe, IconComponent],
  templateUrl: './plan.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanComponent {
  private readonly api = inject(SuscripcionApi);
  protected readonly plan = signal<EstadoPlan | null>(null);
  protected readonly planes = signal<PlanDisponible[]>([]);
  protected readonly periodoAnual = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api
      .obtener()
      .subscribe({
        next: (plan) => this.plan.set(plan),
        error: (error) => this.error.set(mensajeDeError(error)),
      });
    this.api.listarPlanes().subscribe({ next: (planes) => this.planes.set(planes) });
  }

  protected limite(usado: number, maximo: number | null): string {
    return maximo === null ? `${usado} usados · Sin límite` : `${usado} de ${maximo} usados`;
  }

  protected porcentaje(usado: number, maximo: number | null): number {
    return maximo === null ? 0 : Math.min(100, Math.round((usado / maximo) * 100));
  }

  protected cambiarPeriodo(anual: boolean): void {
    this.periodoAnual.set(anual);
  }

  /** Traduce los identificadores internos sin mostrar etiquetas de ensayo al cliente. */
  protected nombrePlan(plan: Pick<EstadoPlan | PlanDisponible, 'codigo' | 'nombre'>): string {
    return plan.codigo === 'PRUEBA' ? 'Plan inicial' : plan.nombre;
  }

  /** Estado visible, independiente de los nombres técnicos que devuelve la API. */
  protected estadoPlan(estado: EstadoPlan['estado']): string {
    return estado === 'Prueba' ? 'Habilitado' : estado;
  }
}
