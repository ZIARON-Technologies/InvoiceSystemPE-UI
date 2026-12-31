import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { ACTION_TEXT } from '../../../../core/models/audit.model';
import {
  TechnicalEvent,
  PageQuery,
  PlatformApi,
  PlatformAuditRecord,
} from '../../../../core/services/api/platform.api';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday, addDays } from '../../../../core/utils/dates';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Registros por página. */
const SIZE = 50;

/**
 * Auditoría de toda la plataforma y eventos técnicos (permiso de plataforma y MFA; cada consulta queda auditada). Solo
 * lectura, hasta 93 días por consulta, paginación sin total (`haySiguiente`).
 */
@Component({
  selector: 'app-platform-audit',
  imports: [DatePipe, ReactiveFormsModule, DatePickerComponent, IconComponent],
  template: `
    <section class="ui-card">
      <div class="flex gap-1 border-b border-line px-[1.15rem] pt-3" role="tablist">
        <button
          type="button"
          role="tab"
          class="ui-btn ui-btn-sm"
          [class.ui-btn-primary]="currentView() === 'audit'"
          [class.ui-btn-ghost]="currentView() !== 'audit'"
          [attr.aria-selected]="currentView() === 'audit'"
          (click)="changeView('audit')"
        >
          Auditoría</button
        ><button
          type="button"
          role="tab"
          class="ui-btn ui-btn-sm"
          [class.ui-btn-primary]="currentView() === 'events'"
          [class.ui-btn-ghost]="currentView() !== 'events'"
          [attr.aria-selected]="currentView() === 'events'"
          (click)="changeView('events')"
        >
          Eventos técnicos
        </button>
      </div>

      <form
        class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-2 lg:grid-cols-6"
        [formGroup]="filters"
        (ngSubmit)="search()"
      >
        @if (currentView() === 'audit') {
          <div class="ui-field">
            <label class="ui-label" for="pa-accion">Acción (inicio)</label>
            <input id="pa-accion" class="ui-input" formControlName="action" placeholder="pago." />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-resultado">Resultado</label>
            <select id="pa-resultado" class="ui-select" formControlName="result">
              <option value="">Todos</option>
              <option value="exito">Realizado</option>
              <option value="denegado">Denegado</option>
              <option value="fallido">Fallido</option>
            </select>
          </div>
        } @else {
          <div class="ui-field">
            <label class="ui-label" for="pa-origen">Origen</label>
            <select id="pa-origen" class="ui-select" formControlName="source">
              <option value="">Todos</option>
              <option value="api">API</option>
              <option value="worker">Worker</option>
              <option value="navegador">Navegador</option>
            </select>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-tipo">Tipo</label>
            <select id="pa-tipo" class="ui-select" formControlName="type">
              <option value="">Todos</option>
              <option value="error-no-controlado">Error no controlado</option>
              <option value="tiempo-agotado">Tiempo agotado</option>
              <option value="solicitud-lenta">Solicitud lenta</option>
              <option value="trabajo-fallido">Trabajo fallido</option>
              <option value="error-cliente">Error del navegador</option>
            </select>
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="pa-correlacion">Código de seguimiento</label>
          <input
            id="pa-correlacion"
            class="ui-input"
            formControlName="correlation"
            autocomplete="off"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-desde">Desde</label>
          <app-date-picker
            inputId="pa-desde"
            formControlName="from"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-hasta">Hasta</label>
          <app-date-picker
            inputId="pa-hasta"
            formControlName="until"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="flex items-end">
          <button type="submit" class="ui-btn ui-btn-primary w-full" [disabled]="loading()">
            <app-icon name="search" [size]="16" />Buscar
          </button>
        </div>
      </form>

      @if (loading()) {
        <div class="ui-empty">Cargando…</div>
      } @else if (error(); as message) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ message }}</div>
        </div>
      } @else if (currentView() === 'audit') {
        @if (audit(); as p) {
          @if (p.items.length === 0) {
            <div class="ui-empty">Sin registros con esos filtros.</div>
          } @else {
            <div class="ui-table-wrap">
              <table class="ui-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Acción</th>
                    <th>Resultado</th>
                    <th>Usuario</th>
                    <th>Empresa</th>
                    <th>IP</th>
                    <th>Seguimiento</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of p.items; track $index) {
                    <tr>
                      <td class="whitespace-nowrap">{{ r.date | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                      <td>{{ text(r.action) }}</td>
                      <td>{{ r.result }}</td>
                      <td>{{ r.userEmail ?? 'Sistema' }}</td>
                      <td>{{ r.rucCompany ?? '—' }}</td>
                      <td class="font-mono">{{ r.ip ?? '—' }}</td>
                      <td class="font-mono text-xs">{{ r.correlation ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="ui-pager">
            <span>Página {{ p.pageNumber }}</span>
            <div class="flex gap-1">
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.pageNumber <= 1"
                (click)="irA(p.pageNumber - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />Anterior</button
              ><button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="!p.nextHas"
                (click)="irA(p.pageNumber + 1)"
              >
                Siguiente<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        }
      } @else if (events(); as p) {
        @if (p.items.length === 0) {
          <div class="ui-empty">Sin eventos con esos filtros.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Origen</th>
                  <th>Tipo</th>
                  <th>Ruta</th>
                  <th>Estado</th>
                  <th class="is-num">ms</th>
                  <th>Mensaje</th>
                  <th>Seguimiento</th>
                </tr>
              </thead>
              <tbody>
                @for (e of p.items; track $index) {
                  <tr>
                    <td class="whitespace-nowrap">{{ e.date | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                    <td>{{ e.source }}</td>
                    <td>{{ e.type }}</td>
                    <td class="break-all">{{ e.method }} {{ e.path }}</td>
                    <td>{{ e.code ?? '—' }}</td>
                    <td class="is-num">{{ e.durationMs ?? '—' }}</td>
                    <td class="break-words">{{ e.message }}</td>
                    <td class="font-mono text-xs">{{ e.correlation ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <div class="ui-pager">
          <span>Página {{ p.pageNumber }}</span>
          <div class="flex gap-1">
            <button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="p.pageNumber <= 1"
              (click)="irA(p.pageNumber - 1)"
            >
              <app-icon name="chevron-left" [size]="16" />Anterior</button
            ><button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="!p.nextHas"
              (click)="irA(p.pageNumber + 1)"
            >
              Siguiente<app-icon name="chevron-right" [size]="16" />
            </button>
          </div>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAuditComponent {
  private readonly api = inject(PlatformApi);

  protected readonly today = peruToday();
  protected readonly currentView = signal<'audit' | 'events'>('audit');
  protected readonly filters = inject(NonNullableFormBuilder).group({
    action: '',
    result: '',
    source: '',
    type: '',
    correlation: '',
    from: addDays(this.today, -7),
    until: this.today,
  });
  protected readonly audit = signal<PageQuery<PlatformAuditRecord> | null>(null);
  protected readonly events = signal<PageQuery<TechnicalEvent> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private pageNumber = 1;

  constructor() {
    this.load();
  }

  protected text(action: string): string {
    return ACTION_TEXT[action] ?? action;
  }

  protected changeView(currentView: 'audit' | 'events'): void {
    this.currentView.set(currentView);
    this.search();
  }

  protected search(): void {
    this.pageNumber = 1;
    this.load();
  }

  protected irA(number: number): void {
    this.pageNumber = number;
    this.load();
  }

  private load(): void {
    const f = this.filters.getRawValue();
    if (f.from && f.until && f.from > f.until) {
      this.error.set('La fecha "Desde" debe ser anterior o igual a "Hasta".');
      return;
    }
    // Días completos en hora de Perú (UTC−5).
    const filters = {
      ...f,
      from: f.from ? `${f.from}T05:00:00Z` : null,
      until: f.until ? `${addDays(f.until, 1)}T05:00:00Z` : null,
      pageNumber: this.pageNumber,
      size: SIZE,
    };
    this.loading.set(true);
    this.error.set(null);
    const error = (e: unknown) => {
      this.error.set(errorMessage(e, 'No pudimos consultar. Revisa tu acceso de plataforma.'));
      this.loading.set(false);
    };
    if (this.currentView() === 'audit') {
      this.api.audit({ ...filters, source: null, type: null }).subscribe({
        next: (p) => {
          this.audit.set(p);
          this.loading.set(false);
        },
        error,
      });
    } else {
      this.api.technicalEvents({ ...filters, action: null, result: null }).subscribe({
        next: (p) => {
          this.events.set(p);
          this.loading.set(false);
        },
        error,
      });
    }
  }
}
