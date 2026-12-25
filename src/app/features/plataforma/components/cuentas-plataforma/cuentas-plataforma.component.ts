import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { PERMISOS_PLATAFORMA } from '../../../../core/models/permisos';
import { Pagina } from '../../../../core/services/api/contratacion.api';
import {
  CuentaPlataforma,
  EstadoCuentaPlataforma,
  PagoCuenta,
  PeriodoCuenta,
  PlataformaApi,
  ResumenPlataforma,
} from '../../../../core/services/api/plataforma.api';
import { AccesoPlataformaService } from '../../../../core/services/plataforma/acceso-plataforma.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { TendenciasPlataformaComponent } from '../tendencias-plataforma/tendencias-plataforma.component';

const TAMANO = 20;

/** Texto y color de cada estado de cuenta. */
const ESTADOS: Record<EstadoCuentaPlataforma, { texto: string; clase: string }> = {
  SinSuscripcion: { texto: 'Sin plan', clase: 'is-info' },
  Prueba: { texto: 'En prueba', clase: 'is-info' },
  Activa: { texto: 'Plan activo', clase: 'is-ok' },
  Vencida: { texto: 'Vencida', clase: 'is-warn' },
  Cancelada: { texto: 'Cancelada', clase: 'is-err' },
  Suspendida: { texto: 'Suspendida', clase: 'is-err' },
  Desconocida: { texto: 'Por revisar', clase: 'is-warn' },
};

/**
 * Cuentas cliente: indicadores, búsqueda y detalle de períodos y pagos; cada consulta queda auditada. Los importes son
 * de períodos aplicados, no ingresos conciliados. Quien resuelve pagos puede rehabilitar los períodos bloqueados por una
 * devolución, disputa o reversión, una vez revisadas todas las incidencias de la cuenta.
 */
@Component({
  selector: 'app-cuentas-plataforma',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    IconComponent,
    ModalComponent,
    TendenciasPlataformaComponent,
  ],
  template: `
    <div class="flex flex-col gap-4">
      @if (resumen(); as r) {
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">Con plan activo</span>
            <div class="ui-kpi-value">{{ r.planesActivos }}</div>
            <span class="text-xs text-dim">{{ r.enPrueba }} en prueba</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">Vencidas o suspendidas</span>
            <div class="ui-kpi-value">{{ r.vencidas + r.suspendidas }}</div>
            <span class="text-xs text-dim">{{ r.canceladas }} canceladas</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">Pagos por revisar</span>
            <div class="ui-kpi-value">{{ r.vouchersPendientes + r.intentosSinAplicar }}</div>
            <span class="text-xs text-dim">{{ r.intentosAmbiguos }} con resultado desconocido</span>
          </article>
          <article class="ui-card ui-kpi">
            <span class="text-[0.82rem] font-medium text-muted">Períodos del mes</span>
            <div class="ui-kpi-value">S/ {{ r.importePeriodosAplicadosMes | number: '1.2-2' }}</div>
            <span class="text-xs text-dim"
              >{{ r.periodosAplicadosMes }} aplicados (no conciliado)</span
            >
          </article>
        </div>
      }

      <app-tendencias-plataforma />

      <section class="ui-card" aria-labelledby="cuentas-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="building-2" [size]="17" /></span>
          <h2 class="ui-card-title min-w-0 flex-1" id="cuentas-titulo">Cuentas</h2>
        </div>
        <form
          class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-[2fr_1fr_auto_auto]"
          [formGroup]="filtros"
          (ngSubmit)="buscar()"
        >
          <div class="ui-field">
            <label class="ui-label" for="cp-texto">Nombre o correo</label>
            <input id="cp-texto" class="ui-input" formControlName="texto" autocomplete="off" />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="cp-estado">Estado</label>
            <select id="cp-estado" class="ui-select" formControlName="estado">
              <option value="">Todos</option>
              @for (e of estados; track e.valor) {
                <option [value]="e.valor">{{ e.texto }}</option>
              }
            </select>
          </div>
          <label class="ui-check self-end pb-3">
            <input type="checkbox" formControlName="porVencer" />Vencen en 30 días
          </label>
          <div class="flex items-end">
            <button type="submit" class="ui-btn ui-btn-primary w-full">
              <app-icon name="search" [size]="16" />Buscar
            </button>
          </div>
        </form>
        @if (error(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (pagina(); as p) {
          @if (p.items.length === 0) {
            <div class="ui-empty">No hay cuentas con esos filtros.</div>
          } @else {
            <div class="ui-table-wrap">
              <table class="ui-table">
                <thead>
                  <tr>
                    <th>Cuenta</th>
                    <th>Estado</th>
                    <th>Plan</th>
                    <th>Vence</th>
                    <th class="is-num">Constancias</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of p.items; track c.idPublico) {
                    <tr>
                      <td>
                        <div class="font-medium">{{ c.nombre }}</div>
                        <div class="text-xs text-dim">{{ c.correoContacto ?? '' }}</div>
                      </td>
                      <td>
                        <span class="ui-status" [class]="'ui-status ' + estado(c.estado).clase">{{
                          estado(c.estado).texto
                        }}</span>
                      </td>
                      <td>{{ c.nombrePlan ?? '—' }}</td>
                      <td>{{ c.venceEl ? (c.venceEl | date: 'dd/MM/yyyy') : '—' }}</td>
                      <td class="is-num">{{ c.vouchersPendientes }}</td>
                      <td>
                        <button
                          class="ui-btn ui-btn-ghost ui-btn-sm"
                          type="button"
                          (click)="ver(c)"
                        >
                          <app-icon name="eye" [size]="15" />Detalle
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="ui-pager">
            <span>{{ p.total }} cuentas · página {{ p.numeroPagina }}</span>
            <div class="flex gap-1">
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.numeroPagina <= 1"
                (click)="irA(p.numeroPagina - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />Anterior</button
              ><button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.numeroPagina * p.tamano >= p.total"
                (click)="irA(p.numeroPagina + 1)"
              >
                Siguiente<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        } @else {
          <div class="ui-empty">Cargando…</div>
        }
      </section>
    </div>

    <app-modal
      [(abierto)]="detalleAbierto"
      [titulo]="cuenta()?.nombre ?? 'Cuenta'"
      subtitulo="Períodos contratados y pagos verificados (sin referencias del proveedor)."
      ancho="lg"
    >
      @if (errorDetalle(); as e) {
        <div class="ui-alert is-err" role="alert">{{ e }}</div>
      }
      <h3 class="mb-2 text-sm font-semibold">Períodos</h3>
      @if (periodos().length === 0) {
        <p class="text-sm text-muted">Sin períodos.</p>
      } @else {
        <div class="ui-table-wrap mb-4">
          <table class="ui-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Desde</th>
                <th>Hasta</th>
                <th class="is-num">Importe</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (pe of periodos(); track $index) {
                <tr>
                  <td>{{ pe.nombrePlan }} · {{ pe.ciclo === 'Anual' ? 'anual' : 'mensual' }}</td>
                  <td>{{ pe.inicio | date: 'dd/MM/yyyy' }}</td>
                  <td>{{ pe.fin | date: 'dd/MM/yyyy' }}</td>
                  <td class="is-num">{{ pe.moneda }} {{ pe.importe | number: '1.2-2' }}</td>
                  <td>
                    @if (pe.bloqueadoPorPago) {
                      <span class="ui-status is-err">Bloqueado por pago</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (bloqueados() > 0) {
        <div class="mb-4 rounded-lg border border-line bg-surface-2 p-3">
          <p class="m-0 text-sm">
            <strong>{{ bloqueados() }} período(s) vigente(s) bloqueado(s) por un pago.</strong>
            Rehabilítalos cuando la incidencia esté resuelta: primero revisa todas las incidencias
            de la cuenta en "Pagos y vouchers".
          </p>
          @if (puedeResolver()) {
            <div class="ui-field mt-3">
              <label class="ui-label" for="cp-rehabilitar">Motivo (qué se resolvió)</label>
              <textarea
                id="cp-rehabilitar"
                class="ui-input min-h-16"
                maxlength="500"
                [(ngModel)]="motivo"
              ></textarea>
            </div>
            <button
              class="ui-btn ui-btn-primary ui-btn-sm mt-2"
              type="button"
              [disabled]="ocupado() || !motivo.trim()"
              (click)="rehabilitar()"
            >
              <app-icon name="shield-check" [size]="15" />Rehabilitar períodos
            </button>
          }
        </div>
      }
      <h3 class="mb-2 text-sm font-semibold">Pagos</h3>
      @if (pagos().length === 0) {
        <p class="text-sm text-muted">
          Sin pagos por pasarela (las transferencias están en Pagos).
        </p>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Medio</th>
                <th class="is-num">Importe</th>
                <th>Situación</th>
              </tr>
            </thead>
            <tbody>
              @for (pa of pagos(); track pa.pagoId) {
                <tr>
                  <td>{{ pa.verificadoEl | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>{{ pa.medio }}</td>
                  <td class="is-num">{{ pa.moneda }} {{ pa.importe | number: '1.2-2' }}</td>
                  <td>{{ situacion(pa) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="detalleAbierto.set(false)">
          Cerrar
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CuentasPlataformaComponent {
  private readonly api = inject(PlataformaApi);
  private readonly acceso = inject(AccesoPlataformaService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly estados = Object.entries(ESTADOS).map(([valor, e]) => ({
    valor,
    texto: e.texto,
  }));
  protected readonly filtros = inject(NonNullableFormBuilder).group({
    texto: '',
    estado: '' as EstadoCuentaPlataforma | '',
    porVencer: false,
  });
  protected readonly resumen = signal<ResumenPlataforma | null>(null);
  protected readonly pagina = signal<Pagina<CuentaPlataforma> | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly detalleAbierto = signal(false);
  protected readonly cuenta = signal<CuentaPlataforma | null>(null);
  protected readonly periodos = signal<PeriodoCuenta[]>([]);
  protected readonly pagos = signal<PagoCuenta[]>([]);
  protected readonly errorDetalle = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected motivo = '';
  private numeroPagina = 1;

  /** Períodos que aún no terminan y siguen bloqueados por una incidencia de pago. */
  protected readonly bloqueados = computed(
    () =>
      this.periodos().filter((p) => p.bloqueadoPorPago && Date.parse(p.fin) > Date.now()).length,
  );
  protected readonly puedeResolver = computed(() =>
    this.acceso.permisos().has(PERMISOS_PLATAFORMA.pagosResolver),
  );

  constructor() {
    this.api.resumen().subscribe({
      next: (r) => this.resumen.set(r),
      error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar los indicadores.')),
    });
    this.cargar();
  }

  protected estado(estado: EstadoCuentaPlataforma) {
    return ESTADOS[estado] ?? ESTADOS.Desconocida;
  }

  protected situacion(p: PagoCuenta): string {
    if (p.disputaDetectada) return 'En disputa';
    if (p.reversionDetectada) return 'Revertido';
    if (p.centimosDevueltos > 0) return `Devuelto S/ ${(p.centimosDevueltos / 100).toFixed(2)}`;
    if (p.revisionRequerida) return 'En revisión';
    return p.periodoAplicado ? 'Aplicado' : 'Pendiente de aplicar';
  }

  protected buscar(): void {
    this.numeroPagina = 1;
    this.cargar();
  }

  protected irA(numero: number): void {
    this.numeroPagina = numero;
    this.cargar();
  }

  protected async rehabilitar(): Promise<void> {
    const c = this.cuenta();
    const motivo = this.motivo.trim();
    if (!c || !motivo) return;
    const ok = await this.confirm.preguntar({
      titulo: '¿Rehabilitar los períodos?',
      mensaje: `${c.nombre} volverá a usar su plan vigente. La acción queda registrada con tu motivo.`,
      aceptar: 'Sí, rehabilitar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api.rehabilitarPeriodos(c.idPublico, motivo).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.toast.mostrar('Períodos rehabilitados.', 'ok');
        this.ver(c);
        this.cargar();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.errorDetalle.set(mensajeDeError(e, 'No se pudo rehabilitar.'));
      },
    });
  }

  protected ver(c: CuentaPlataforma): void {
    this.motivo = '';
    this.cuenta.set(c);
    this.periodos.set([]);
    this.pagos.set([]);
    this.errorDetalle.set(null);
    this.detalleAbierto.set(true);
    const error = (e: unknown) =>
      this.errorDetalle.set(mensajeDeError(e, 'No pudimos cargar el detalle.'));
    this.api
      .periodosCuenta(c.idPublico)
      .subscribe({ next: (p) => this.periodos.set(p.items), error });
    this.api.pagosCuenta(c.idPublico).subscribe({ next: (p) => this.pagos.set(p.items), error });
  }

  private cargar(): void {
    const f = this.filtros.getRawValue();
    this.error.set(null);
    this.api
      .cuentas({
        texto: f.texto,
        estado: f.estado,
        vencenEnDias: f.porVencer ? 30 : null,
        numeroPagina: this.numeroPagina,
        tamano: TAMANO,
      })
      .subscribe({
        next: (p) => this.pagina.set(p),
        error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar las cuentas.')),
      });
  }
}
