import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  CicloFacturacion,
  ContratacionApi,
  CotizacionCambio,
  CotizacionCupon,
  CotizacionPlan,
} from '../../../../core/services/api/contratacion.api';
import { EstadoPlan, PlanDisponible } from '../../../../core/services/api/suscripcion.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { nuevaClaveIdempotencia } from '../../../../core/utils/claves';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Resultado de la cotización, según el tipo de contratación. */
type Cotizacion =
  | { tipo: 'plan'; datos: CotizacionPlan }
  | { tipo: 'cupon'; datos: CotizacionCupon }
  | { tipo: 'cambio'; datos: CotizacionCambio };

/**
 * Contratar o cambiar de plan. El importe lo calcula la API (cotización) y la orden se crea con una clave de
 * idempotencia que se conserva mientras no cambien plan, ciclo, cupón o modalidad: si se corta la conexión y se vuelve a
 * pulsar, la API devuelve la misma orden. Crear la orden no cobra nada.
 */
@Component({
  selector: 'app-contratacion',
  imports: [DatePipe, DecimalPipe, FormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [(abierto)]="abierto"
      [titulo]="
        esRenovacion() ? 'Renovar tu plan' : esCambio() ? 'Cambiar de plan' : 'Contratar un plan'
      "
      [subtitulo]="
        esRenovacion()
          ? 'El nuevo período empieza cuando termine el actual: no pierdes días. Todavía no se cobra nada.'
          : 'Calculamos el importe y creamos la orden. Todavía no se cobra nada.'
      "
      ancho="md"
    >
      <div class="flex flex-col gap-4">
        <div class="ui-field">
          <label class="ui-label" for="contratacion-plan">Plan</label>
          <select
            id="contratacion-plan"
            class="ui-select"
            [ngModel]="codigo()"
            (ngModelChange)="cambiar(() => codigo.set($event), true)"
          >
            @for (p of planesContratables(); track p.codigo) {
              <option [value]="p.codigo">{{ p.nombre }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <span class="ui-label">Ciclo de pago</span>
          <div class="flex flex-wrap gap-4">
            <label class="ui-check"
              ><input
                type="radio"
                name="contratacion-ciclo"
                [checked]="ciclo() === 'Mensual'"
                (change)="cambiar(() => ciclo.set('Mensual'), true)"
              />Mensual</label
            >
            <label class="ui-check"
              ><input
                type="radio"
                name="contratacion-ciclo"
                [checked]="ciclo() === 'Anual'"
                (change)="cambiar(() => ciclo.set('Anual'), true)"
              />Anual</label
            >
          </div>
        </div>
        @if (esRenovacion()) {
          <p class="m-0 text-sm text-muted">
            Es tu plan actual: se renueva al terminar tu período. Si prefieres otro plan, elígelo
            arriba.
          </p>
        } @else if (esCambio()) {
          <div class="ui-field">
            <span class="ui-label">¿Cuándo aplicar el cambio?</span>
            <div class="flex flex-col gap-2">
              <label class="ui-check"
                ><input
                  type="radio"
                  name="contratacion-momento"
                  [checked]="!alFinalizar()"
                  (change)="cambiar(() => alFinalizar.set(false), true)"
                />Ahora (se descuenta lo no usado de tu plan actual)</label
              >
              <label class="ui-check"
                ><input
                  type="radio"
                  name="contratacion-momento"
                  [checked]="alFinalizar()"
                  (change)="cambiar(() => alFinalizar.set(true), true)"
                />Cuando termine tu período actual</label
              >
            </div>
          </div>
        } @else {
          <div class="ui-field">
            <label class="ui-label" for="contratacion-cupon">Cupón (opcional)</label>
            <input
              id="contratacion-cupon"
              class="ui-input"
              autocomplete="off"
              maxlength="40"
              [ngModel]="cupon()"
              (ngModelChange)="cambiar(() => cupon.set($event))"
            />
          </div>
        }

        @if (error(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
          </div>
        }

        @if (cotizacion(); as c) {
          <div class="rounded-lg border border-line bg-surface-2 p-4 text-sm" aria-live="polite">
            @switch (c.tipo) {
              @case ('plan') {
                <p class="m-0">
                  {{ c.datos.nombrePlan }} · {{ c.datos.ciclo === 'Anual' ? 'anual' : 'mensual' }}
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.datos.importeReferencial | number: '1.2-2' }}
                </p>
              }
              @case ('cupon') {
                <p class="m-0">
                  {{ c.datos.nombrePlan }} con el cupón {{ c.datos.codigoCupon }} ({{
                    c.datos.porcentaje | number: '1.0-2'
                  }}%)
                </p>
                <p class="m-0 mt-1 text-muted">
                  Precio S/ {{ c.datos.precioPeriodo | number: '1.2-2' }} · Descuento S/
                  {{ c.datos.descuento | number: '1.2-2' }}
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.datos.total | number: '1.2-2' }}
                </p>
              }
              @case ('cambio') {
                <p class="m-0">
                  {{ esRenovacion() ? 'Renovación de ' : '' }}{{ c.datos.nombrePlan }} · del
                  {{ c.datos.inicioPropuesto | date: 'dd/MM/yyyy' }} al
                  {{ c.datos.finPropuesto | date: 'dd/MM/yyyy' }}
                </p>
                <p class="m-0 mt-1 text-muted">
                  Precio del período S/ {{ c.datos.precioPeriodo | number: '1.2-2' }}
                  @if (c.datos.creditoNoConsumido > 0) {
                    · Crédito de tu plan actual S/
                    {{ c.datos.creditoNoConsumido | number: '1.2-2' }}
                  }
                  @if (c.datos.descuentoPromocional > 0) {
                    · Descuento S/ {{ c.datos.descuentoPromocional | number: '1.2-2' }}
                  }
                </p>
                <p class="m-0 mt-2 font-display text-2xl font-semibold">
                  S/ {{ c.datos.importeReferencial | number: '1.2-2' }}
                </p>
              }
            }
            <p class="m-0 mt-2 text-xs text-dim">
              Importe calculado ahora; la orden lo confirma al crearse.
            </p>
          </div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="abierto.set(false)">
          Cancelar
        </button>
        @if (cotizacion()) {
          <button
            class="ui-btn ui-btn-primary"
            type="button"
            [disabled]="ocupado()"
            (click)="crearOrden()"
          >
            <app-icon name="file-check-2" [size]="16" />Crear orden
          </button>
        } @else {
          <button
            class="ui-btn ui-btn-primary"
            type="button"
            [disabled]="ocupado() || !codigo()"
            (click)="cotizar()"
          >
            <app-icon name="banknote" [size]="16" />{{
              cupon().trim() ? 'Aplicar cupón' : 'Calcular importe'
            }}
          </button>
        }
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContratacionComponent {
  private readonly api = inject(ContratacionApi);
  private readonly confirmar = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly abierto = model(false);
  readonly planes = input<PlanDisponible[]>([]);
  readonly estado = input<EstadoPlan | null>(null);
  /** Plan elegido en la tarjeta, si se abrió desde ella. */
  readonly planInicial = input<string | null>(null);
  readonly ordenCreada = output<void>();

  protected readonly codigo = signal('');
  protected readonly ciclo = signal<CicloFacturacion>('Mensual');
  protected readonly alFinalizar = signal(false);
  protected readonly cupon = signal('');
  protected readonly cotizacion = signal<Cotizacion | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  private clave = nuevaClaveIdempotencia();

  /** Con un plan pagado vigente, la contratación es un cambio de plan. */
  protected readonly esCambio = computed(() => this.estado()?.estado === 'Activa');
  /** Con el mismo plan vigente, el cambio es una renovación: siempre empieza al terminar el período actual. */
  protected readonly esRenovacion = computed(
    () =>
      this.esCambio() && !this.estado()?.personalizado && this.codigo() === this.estado()?.codigo,
  );
  /** Los planes gratuitos no se contratan con una orden. */
  protected readonly planesContratables = computed(() =>
    this.planes().filter((p) => p.precioMensual > 0 || p.precioAnual > 0),
  );

  /** Se llama al abrir con el plan y el ciclo elegidos en la página; el importe se calcula solo. */
  preparar(codigo: string | null, ciclo: CicloFacturacion = 'Mensual'): void {
    this.codigo.set(codigo ?? this.planesContratables()[0]?.codigo ?? '');
    this.ciclo.set(ciclo);
    this.alFinalizar.set(false);
    this.cupon.set('');
    this.reiniciar();
    if (this.codigo()) {
      this.cotizar();
    }
  }

  /** Cualquier cambio en los datos invalida la cotización y la clave de la orden. */
  protected cambiar(accion: () => void, recalcular = false): void {
    accion();
    this.reiniciar();
    // Plan, ciclo y modalidad se cotizan solos; el cupón espera a "Aplicar cupón".
    if (recalcular && this.codigo()) {
      this.cotizar();
    }
  }

  protected cotizar(): void {
    const codigo = this.codigo();
    const ciclo = this.ciclo();
    const cupon = this.cupon().trim();
    this.ocupado.set(true);
    this.error.set(null);
    const fin = {
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos calcular el importe.'));
        this.ocupado.set(false);
      },
    };
    if (this.esCambio()) {
      this.api.cotizarCambio(codigo, ciclo, this.esRenovacion() || this.alFinalizar()).subscribe({
        next: (datos) => this.cotizado({ tipo: 'cambio', datos }),
        ...fin,
      });
    } else if (cupon) {
      this.api.cotizarCupon(codigo, ciclo, cupon).subscribe({
        next: (datos) => this.cotizado({ tipo: 'cupon', datos }),
        ...fin,
      });
    } else {
      this.api.cotizar(codigo, ciclo).subscribe({
        next: (datos) => this.cotizado({ tipo: 'plan', datos }),
        ...fin,
      });
    }
  }

  protected async crearOrden(): Promise<void> {
    const c = this.cotizacion();
    if (!c) {
      return;
    }
    const importe = c.tipo === 'cupon' ? c.datos.total : c.datos.importeReferencial;
    const confirmado = await this.confirmar.preguntar({
      titulo: '¿Crear la orden?',
      mensaje: `Plan ${c.datos.nombrePlan}, ${c.datos.ciclo === 'Anual' ? 'anual' : 'mensual'}, por S/ ${importe.toFixed(2)}. Después eliges cómo pagar; crear la orden no cobra nada.`,
      aceptar: 'Sí, crear la orden',
    });
    if (!confirmado) {
      return;
    }
    this.ocupado.set(true);
    this.error.set(null);
    const listo = {
      next: () => {
        this.ocupado.set(false);
        this.toast.mostrar('Orden creada. Elige cómo pagarla en "Tus órdenes".', 'ok');
        this.abierto.set(false);
        this.ordenCreada.emit();
      },
      // La clave se conserva: reintentar devuelve la misma orden si la API alcanzó a crearla.
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos crear la orden. Inténtalo de nuevo.'));
        this.ocupado.set(false);
      },
    };
    if (c.tipo === 'cambio') {
      this.api
        .crearOrdenCambio(
          c.datos.codigoPlan,
          c.datos.ciclo,
          c.datos.alFinalizar,
          c.datos.importeReferencial,
          this.clave,
        )
        .subscribe(listo);
    } else if (c.tipo === 'cupon') {
      this.api
        .crearOrdenCupon(
          c.datos.codigoPlan,
          c.datos.ciclo,
          c.datos.codigoCupon,
          c.datos.precioPeriodo,
          c.datos.descuento,
          this.clave,
        )
        .subscribe(listo);
    } else {
      this.api
        .crearOrden(c.datos.codigoPlan, c.datos.ciclo, c.datos.importeReferencial, this.clave)
        .subscribe(listo);
    }
  }

  private cotizado(cotizacion: Cotizacion): void {
    this.cotizacion.set(cotizacion);
    this.ocupado.set(false);
  }

  private reiniciar(): void {
    this.cotizacion.set(null);
    this.error.set(null);
    this.clave = nuevaClaveIdempotencia();
  }
}
