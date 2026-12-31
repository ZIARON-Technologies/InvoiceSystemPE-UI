import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  PlataformaApi,
  TendenciaMensualPlataforma,
} from '../../../../core/services/api/plataforma.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Un indicador que se dibuja como columnas por mes. */
interface Serie {
  clave: keyof Omit<TendenciaMensualPlataforma, 'anio' | 'mes'>;
  titulo: string;
  ayuda: string;
  soles: boolean;
}

const SERIES: readonly Serie[] = [
  {
    clave: 'cuentasNuevas',
    titulo: 'Cuentas nuevas',
    ayuda: 'Registros del mes',
    soles: false,
  },
  {
    clave: 'primerasContrataciones',
    titulo: 'Primeras contrataciones',
    ayuda: 'Cuentas que pagaron su primer plan',
    soles: false,
  },
  {
    clave: 'vencidasSinRenovar',
    titulo: 'Vencidas sin renovar',
    ayuda: 'Último plan pagado terminó en el mes',
    soles: false,
  },
  {
    clave: 'cobradoPasarela',
    titulo: 'Cobrado por pasarela',
    ayuda: 'Pagos verificados menos devoluciones (S/)',
    soles: true,
  },
];

/**
 * "Cómo va el negocio": cuatro gráficos pequeños de columnas (uno por indicador, cada uno con su propia escala) de los
 * últimos 12 meses de Perú, con el valor de cada mes al pasar el puntero o enfocar la columna, y una tabla con todos
 * los números. Las transferencias aprobadas cuentan en los períodos, no en lo cobrado por pasarela.
 */
@Component({
  selector: 'app-tendencias-plataforma',
  imports: [DecimalPipe, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="tendencias-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="chart-column" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="tendencias-titulo">Cómo va el negocio</h2>
          <div class="ui-card-subtitle">
            Últimos 12 meses (hora de Perú). El mes actual va hasta hoy.
          </div>
        </div>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      } @else if (datos() === null) {
        <div class="ui-empty">Cargando…</div>
      } @else {
        <div class="grid gap-4 p-[1.15rem] sm:grid-cols-2 xl:grid-cols-4">
          @for (s of series; track s.clave) {
            @let maximo = maximos()[s.clave];
            <figure class="m-0 flex min-w-0 flex-col gap-2">
              <figcaption>
                <span class="block text-[0.84rem] font-semibold">{{ s.titulo }}</span>
                <span class="block text-xs text-dim">{{ s.ayuda }}</span>
                <span class="block font-display text-lg font-semibold">
                  {{ s.soles ? 'S/ ' : '' }}{{ actual(s) | number: (s.soles ? '1.2-2' : '1.0-0') }}
                  <span class="text-xs font-normal text-dim">este mes</span>
                </span>
              </figcaption>
              <div class="flex h-24 items-end gap-[2px] border-b border-line" role="list">
                @for (m of datos(); track m.anio * 12 + m.mes) {
                  <div
                    class="group relative flex h-full min-w-0 flex-1 items-end"
                    role="listitem"
                    tabindex="0"
                    [attr.aria-label]="etiqueta(m) + ': ' + texto(s, m)"
                  >
                    <div
                      class="w-full rounded-t bg-primary transition-opacity group-hover:opacity-80"
                      [style.height.%]="maximo > 0 ? (m[s.clave] / maximo) * 100 : 0"
                      [class.min-h-[2px]]="m[s.clave] > 0"
                    ></div>
                    <span
                      class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block"
                      aria-hidden="true"
                      >{{ etiqueta(m) }} · <strong>{{ texto(s, m) }}</strong></span
                    >
                  </div>
                }
              </div>
              <div class="flex justify-between text-[0.7rem] text-dim" aria-hidden="true">
                <span>{{ etiqueta(datos()![0]) }}</span>
                <span>{{ etiqueta(datos()![datos()!.length - 1]) }}</span>
              </div>
            </figure>
          }
        </div>
        <details class="border-t border-line px-[1.15rem] py-3">
          <summary class="cursor-pointer text-sm font-medium">Ver como tabla</summary>
          <div class="ui-table-wrap mt-3">
            <table class="ui-table">
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col" class="text-right">Cuentas nuevas</th>
                  <th scope="col" class="text-right">Primeras contrataciones</th>
                  <th scope="col" class="text-right">Vencidas sin renovar</th>
                  <th scope="col" class="text-right">Períodos aplicados</th>
                  <th scope="col" class="text-right">Importe de períodos (S/)</th>
                  <th scope="col" class="text-right">Cobrado por pasarela (S/)</th>
                </tr>
              </thead>
              <tbody>
                @for (m of datos(); track m.anio * 12 + m.mes) {
                  <tr>
                    <th scope="row" class="font-medium">{{ etiqueta(m) }}</th>
                    <td class="text-right">{{ m.cuentasNuevas }}</td>
                    <td class="text-right">{{ m.primerasContrataciones }}</td>
                    <td class="text-right">{{ m.vencidasSinRenovar }}</td>
                    <td class="text-right">{{ m.periodosAplicados }}</td>
                    <td class="text-right">{{ m.importePeriodos | number: '1.2-2' }}</td>
                    <td class="text-right">{{ m.cobradoPasarela | number: '1.2-2' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="m-0 mt-2 text-xs text-dim">
            El importe de períodos incluye transferencias aprobadas y no es ingreso conciliado.
          </p>
        </details>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TendenciasPlataformaComponent {
  private readonly api = inject(PlataformaApi);

  protected readonly series = SERIES;
  protected readonly datos = signal<TendenciaMensualPlataforma[] | null>(null);
  protected readonly error = signal<string | null>(null);

  /** Máximo de cada indicador: cada gráfico tiene su propia escala (no se comparan entre sí). */
  protected readonly maximos = computed(() => {
    const datos = this.datos() ?? [];
    return Object.fromEntries(
      SERIES.map((s) => [s.clave, Math.max(0, ...datos.map((m) => m[s.clave]))]),
    ) as Record<Serie['clave'], number>;
  });

  constructor() {
    this.api.tendencias(12).subscribe({
      next: (datos) => this.datos.set(datos),
      error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar las tendencias.')),
    });
  }

  protected etiqueta(m: TendenciaMensualPlataforma): string {
    return `${MESES[m.mes - 1]} ${String(m.anio).slice(2)}`;
  }

  protected actual(s: Serie): number {
    const datos = this.datos();
    return datos?.length ? datos[datos.length - 1][s.clave] : 0;
  }

  protected texto(s: Serie, m: TendenciaMensualPlataforma): string {
    const valor = m[s.clave];
    return s.soles
      ? `S/ ${valor.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : String(valor);
  }
}
