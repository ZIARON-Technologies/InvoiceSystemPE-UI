import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  EstadoPlan,
  PlanDisponible,
  SuscripcionApi,
} from '../../../../core/services/api/suscripcion.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import {
  avisarRenovacion,
  diasParaVencer,
  fechaVencimiento,
  textoVencimiento,
} from '../../../../core/utils/renovacion';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ContratacionComponent } from '../contratacion/contratacion.component';
import { OrdenesComponent } from '../ordenes/ordenes.component';
import { PlanAMedidaComponent } from '../plan-a-medida/plan-a-medida.component';

/** Estado claro del plan vigente y del consumo de la cuenta. */
@Component({
  selector: 'app-plan',
  imports: [
    DecimalPipe,
    IconComponent,
    ContratacionComponent,
    OrdenesComponent,
    PlanAMedidaComponent,
  ],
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
      next: (plan) => {
        this.plan.set(plan);
        // De entrada queda marcado el plan actual; elegir otro mueve la selección.
        this.seleccionado.set(plan.codigo);
      },
      error: (error) => this.error.set(mensajeDeError(error)),
    });
    this.api.listarPlanes().subscribe({ next: (planes) => this.planes.set(planes) });
  }

  /** Uso del plan para las barras: porcentaje y color (rojo al límite, ámbar desde 80%). */
  protected readonly uso = computed(() => {
    const p = this.plan();
    if (!p) return [];
    const barra = (etiqueta: string, usado: number, maximo: number | null) => {
      const porcentaje = maximo ? Math.min(100, Math.round((usado / maximo) * 100)) : 0;
      const tono = porcentaje >= 100 ? 'err' : porcentaje >= 80 ? 'warn' : 'primary';
      return { etiqueta, usado, maximo, porcentaje, tono };
    };
    return [
      barra('Empresas', p.empresasUsadas, p.maxEmpresas),
      barra('Usuarios', p.usuariosUsados, p.maxUsuarios),
      barra('Comprobantes este mes', p.comprobantesMesUsados, p.maxComprobantesMes),
    ];
  });

  /** Días para el fin del período pagado (null si no aplica) y si corresponde el aviso de renovación. */
  protected readonly diasVencimiento = computed(() => diasParaVencer(this.plan()));
  protected readonly avisoRenovacion = computed(() => avisarRenovacion(this.diasVencimiento()));
  protected readonly textoVencimiento = textoVencimiento;
  protected readonly fechaVencimiento = fechaVencimiento;

  /** Un plan publicado y activo se renueva desde aquí; uno a medida, con una nueva propuesta. */
  protected readonly renovable = computed(() => {
    const plan = this.plan();
    return (
      plan?.estado === 'Activa' &&
      !plan.personalizado &&
      this.planes().some((p) => p.codigo === plan.codigo)
    );
  });

  /** Abre la renovación del plan actual con su mismo ciclo; el nuevo período empieza al terminar el actual. */
  protected renovar(): void {
    const plan = this.plan();
    if (!plan) return;
    if (!this.renovable()) {
      document.getElementById('plan-a-medida')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    this.contratacion()?.preparar(plan.codigo, plan.ciclo ?? 'Mensual');
    this.contratacionAbierta.set(true);
  }

  /** Plan marcado en la página (aún no se contrata nada). */
  protected readonly seleccionado = signal<string | null>(null);
  protected readonly planElegido = computed(
    () => this.planes().find((p) => p.codigo === this.seleccionado()) ?? null,
  );

  /** El plan con el que trabaja hoy la cuenta (en prueba o activo): se marca y no se vuelve a contratar. */
  protected esActual(item: PlanDisponible): boolean {
    const plan = this.plan();
    return (
      !!plan &&
      plan.codigo === item.codigo &&
      (plan.estado === 'Activa' || plan.estado === 'Prueba')
    );
  }

  /** Se puede marcar el plan actual (vuelve a la selección inicial) o uno de pago. */
  protected seleccionable(item: PlanDisponible): boolean {
    return this.esActual(item) || this.contratable(item);
  }

  /** Solo los planes de pago, distintos del actual, se pueden elegir. */
  protected contratable(item: PlanDisponible): boolean {
    return (item.precioMensual > 0 || item.precioAnual > 0) && !this.esActual(item);
  }

  protected seleccionar(item: PlanDisponible): void {
    if (this.seleccionable(item)) {
      this.seleccionado.set(item.codigo);
    }
  }

  protected irAPlanes(): void {
    document.getElementById('planes')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** El plan a medida sugirió un plan publicado: se marca y se abre su contratación. */
  protected elegirDesdeMedida(codigo: string): void {
    this.seleccionado.set(codigo);
    this.continuar();
  }

  /** Abre la contratación con el plan y el ciclo elegidos; el importe se calcula al abrir. */
  protected continuar(): void {
    const codigo = this.seleccionado();
    if (!codigo) return;
    this.contratacion()?.preparar(codigo, this.periodoAnual() ? 'Anual' : 'Mensual');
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
