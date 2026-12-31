import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  PlatformApi,
  PlatformMonthlyTrend,
} from '../../../../core/services/api/platform.api';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Un indicador que se dibuja como columnas por mes. */
interface Series {
  key: keyof Omit<PlatformMonthlyTrend, 'year' | 'month'>;
  title: string;
  help: string;
  soles: boolean;
}

const SERIES: readonly Series[] = [
  {
    key: 'newAccounts',
    get title() { return tx('platform.newAccounts'); },
    get help() { return tx('platform.signUpsMonth'); },
    soles: false,
  },
  {
    key: 'firstSubscriptions',
    get title() { return tx('platform.firstSubscriptions'); },
    get help() { return tx('platform.accountsPaidTheirFirstPlan'); },
    soles: false,
  },
  {
    key: 'expiredWithoutRenew',
    get title() { return tx('platform.expiredWithoutRenewal'); },
    get help() { return tx('platform.lastPaidPlanEndedMonth'); },
    soles: false,
  },
  {
    key: 'gatewayCharged',
    get title() { return tx('platform.chargedGateway'); },
    get help() { return tx('platform.verifiedPaymentsMinusRefundsS'); },
    soles: true,
  },
];

/**
 * "Cómo va el negocio": cuatro gráficos pequeños de columnas (uno por indicador, cada uno con su propia escala) de los
 * últimos 12 meses de Perú, con el valor de cada mes al pasar el puntero o enfocar la columna, y una tabla con todos
 * los números. Las transferencias aprobadas cuentan en los períodos, no en lo cobrado por pasarela.
 */
@Component({
  selector: 'app-platform-trends',
  imports: [TxPipe, DecimalPipe, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="trends-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="chart-column" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="trends-title">{{ 'platform.howBusinessDoing' | tx }}</h2>
          <div class="ui-card-subtitle">
            {{ 'platform.last12MonthsPeruTime' | tx }}
          </div>
        </div>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      } @else if (data() === null) {
        <div class="ui-empty">{{ 'common.loading' | tx }}</div>
      } @else {
        <div class="grid gap-4 p-[1.15rem] sm:grid-cols-2 xl:grid-cols-4">
          @for (s of series; track s.key) {
            @let max = maxValues()[s.key];
            <figure class="m-0 flex min-w-0 flex-col gap-2">
              <figcaption>
                <span class="block text-[0.84rem] font-semibold">{{ s.title }}</span>
                <span class="block text-xs text-dim">{{ s.help }}</span>
                <span class="block font-display text-lg font-semibold">
                  {{ s.soles ? 'S/ ' : '' }}{{ current(s) | number: (s.soles ? '1.2-2' : '1.0-0') }}
                  <span class="text-xs font-normal text-dim">{{ 'platform.month2' | tx }}</span>
                </span>
              </figcaption>
              <div class="flex h-24 items-end gap-[2px] border-b border-line" role="list">
                @for (m of data(); track m.year * 12 + m.month) {
                  <div
                    class="group relative flex h-full min-w-0 flex-1 items-end"
                    role="listitem"
                    tabindex="0"
                    [attr.aria-label]="label(m) + ': ' + text(s, m)"
                  >
                    <div
                      class="w-full rounded-t bg-primary transition-opacity group-hover:opacity-80"
                      [style.height.%]="max > 0 ? (m[s.key] / max) * 100 : 0"
                      [class.min-h-[2px]]="m[s.key] > 0"
                    ></div>
                    <span
                      class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block"
                      aria-hidden="true"
                      >{{ label(m) }} · <strong>{{ text(s, m) }}</strong></span
                    >
                  </div>
                }
              </div>
              <div class="flex justify-between text-[0.7rem] text-dim" aria-hidden="true">
                <span>{{ label(data()![0]) }}</span>
                <span>{{ label(data()![data()!.length - 1]) }}</span>
              </div>
            </figure>
          }
        </div>
        <details class="border-t border-line px-[1.15rem] py-3">
          <summary class="cursor-pointer text-sm font-medium">{{ 'platform.viewAsTable' | tx }}</summary>
          <div class="ui-table-wrap mt-3">
            <table class="ui-table">
              <thead>
                <tr>
                  <th scope="col">{{ 'platform.month' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.newAccounts' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.firstSubscriptions' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.expiredWithoutRenewal' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.appliedPeriods' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.periodAmountS' | tx }}</th>
                  <th scope="col" class="text-right">{{ 'platform.chargedGatewayS' | tx }}</th>
                </tr>
              </thead>
              <tbody>
                @for (m of data(); track m.year * 12 + m.month) {
                  <tr>
                    <th scope="row" class="font-medium">{{ label(m) }}</th>
                    <td class="text-right">{{ m.newAccounts }}</td>
                    <td class="text-right">{{ m.firstSubscriptions }}</td>
                    <td class="text-right">{{ m.expiredWithoutRenew }}</td>
                    <td class="text-right">{{ m.appliedPeriods }}</td>
                    <td class="text-right">{{ m.periodAmount | number: '1.2-2' }}</td>
                    <td class="text-right">{{ m.gatewayCharged | number: '1.2-2' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="m-0 mt-2 text-xs text-dim">
            {{ 'platform.periodAmountIncludesApprovedTransfers' | tx }}
          </p>
        </details>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformTrendsComponent {
  private readonly api = inject(PlatformApi);

  protected readonly series = SERIES;
  protected readonly data = signal<PlatformMonthlyTrend[] | null>(null);
  protected readonly error = signal<string | null>(null);

  /** Máximo de cada indicador: cada gráfico tiene su propia escala (no se comparan entre sí). */
  protected readonly maxValues = computed(() => {
    const data = this.data() ?? [];
    return Object.fromEntries(
      SERIES.map((s) => [s.key, Math.max(0, ...data.map((m) => m[s.key]))]),
    ) as Record<Series['key'], number>;
  });

  constructor() {
    this.api.trends(12).subscribe({
      next: (data) => this.data.set(data),
      error: (e) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadTrends'))),
    });
  }

  protected label(m: PlatformMonthlyTrend): string {
    return `${MONTHS[m.month - 1]} ${String(m.year).slice(2)}`;
  }

  protected current(s: Series): number {
    const data = this.data();
    return data?.length ? data[data.length - 1][s.key] : 0;
  }

  protected text(s: Series, m: PlatformMonthlyTrend): string {
    const value = m[s.key];
    return s.soles
      ? `S/ ${value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : String(value);
  }
}
