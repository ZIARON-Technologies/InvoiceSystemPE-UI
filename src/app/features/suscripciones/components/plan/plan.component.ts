import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';

import {
  EstadoPlan,
  PlanDisponible,
  SuscripcionApi,
} from '../../../../core/services/api/suscripcion.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ContratacionComponent } from '../contratacion/contratacion.component';
import { OrdenesComponent } from '../ordenes/ordenes.component';

/** Estado claro del plan vigente y del consumo de la cuenta. */
@Component({
  selector: 'app-plan',
  imports: [DecimalPipe, IconComponent, ContratacionComponent, OrdenesComponent],
  templateUrl: './plan.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanComponent {
  private readonly api = inject(SuscripcionApi);
  protected readonly plan = signal<EstadoPlan | null>(null);
  protected readonly planes = signal<PlanDisponible[]>([]);
  protected readonly periodoAnual = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly contratacionAbierta = signal(false);
  private readonly contratacion = viewChild(ContratacionComponent);
  private readonly ordenes = viewChild(OrdenesComponent);

  constructor() {
    this.api.obtener().subscribe({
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

  /** Abre la contratación (o el cambio de plan) con el plan de la tarjeta. */
  protected elegir(codigo: string): void {
    this.contratacion()?.preparar(codigo);
    this.contratacionAbierta.set(true);
  }

  /** Tras crear una orden se actualiza la lista; el plan no cambia hasta que se confirme el pago. */
  protected ordenCreada(): void {
    this.ordenes()?.cargar();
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
