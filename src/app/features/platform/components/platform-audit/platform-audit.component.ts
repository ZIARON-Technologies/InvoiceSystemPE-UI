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

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Registros por página. */
const SIZE = 50;

/**
 * Auditoría de toda la plataforma y eventos técnicos (permiso de plataforma y MFA; cada consulta queda auditada). Solo
 * lectura, hasta 93 días por consulta, paginación sin total (`haySiguiente`).
 */
@Component({
  selector: 'app-platform-audit',
  imports: [TxPipe, DatePipe, ReactiveFormsModule, DatePickerComponent, IconComponent],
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
          {{ 'platform.audit' | tx }}</button
        ><button
          type="button"
          role="tab"
          class="ui-btn ui-btn-sm"
          [class.ui-btn-primary]="currentView() === 'events'"
          [class.ui-btn-ghost]="currentView() !== 'events'"
          [attr.aria-selected]="currentView() === 'events'"
          (click)="changeView('events')"
        >
          {{ 'platform.technicalEvents' | tx }}
        </button>
      </div>

      <form
        class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-2 lg:grid-cols-6"
        [formGroup]="filters"
        (ngSubmit)="search()"
      >
        @if (currentView() === 'audit') {
          <div class="ui-field">
            <label class="ui-label" for="pa-action">{{ 'platform.actionPrefix' | tx }}</label>
            <input id="pa-action" class="ui-input" formControlName="action" placeholder="pago." />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-result">{{ 'common.result' | tx }}</label>
            <select id="pa-result" class="ui-select" formControlName="result">
              <option value="">{{ 'common.all' | tx }}</option>
              <option value="success">{{ 'common.successful' | tx }}</option>
              <option value="denied">{{ 'platform.denied' | tx }}</option>
              <option value="failed">{{ 'platform.failed' | tx }}</option>
            </select>
          </div>
        } @else {
          <div class="ui-field">
            <label class="ui-label" for="pa-source">{{ 'platform.source' | tx }}</label>
            <select id="pa-source" class="ui-select" formControlName="source">
              <option value="">{{ 'common.all' | tx }}</option>
              <option value="api">API</option>
              <option value="worker">Worker</option>
              <option value="browser">{{ 'platform.browser' | tx }}</option>
            </select>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-type">{{ 'common.type' | tx }}</label>
            <select id="pa-type" class="ui-select" formControlName="type">
              <option value="">{{ 'common.all' | tx }}</option>
              <option value="unhandled-error">{{ 'platform.unhandledError' | tx }}</option>
              <option value="timed-out">{{ 'platform.timedOut' | tx }}</option>
              <option value="slow-request">{{ 'platform.slowRequest' | tx }}</option>
              <option value="job-failed">{{ 'platform.failedJob' | tx }}</option>
              <option value="client-error">{{ 'platform.browserError' | tx }}</option>
            </select>
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="pa-correlation">{{ 'platform.traceCode' | tx }}</label>
          <input
            id="pa-correlation"
            class="ui-input"
            formControlName="correlation"
            autocomplete="off"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-from">{{ 'common.from' | tx }}</label>
          <app-date-picker
            inputId="pa-from"
            formControlName="from"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-until">{{ 'common.to' | tx }}</label>
          <app-date-picker
            inputId="pa-until"
            formControlName="until"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="flex items-end">
          <button type="submit" class="ui-btn ui-btn-primary w-full" [disabled]="loading()">
            <app-icon name="search" [size]="16" />{{ 'common.search' | tx }}
          </button>
        </div>
      </form>

      @if (loading()) {
        <div class="ui-empty">{{ 'common.loading' | tx }}</div>
      } @else if (error(); as message) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ message }}</div>
        </div>
      } @else if (currentView() === 'audit') {
        @if (audit(); as p) {
          @if (p.items.length === 0) {
            <div class="ui-empty">{{ 'platform.noRecordsThoseFilters' | tx }}</div>
          } @else {
            <div class="ui-table-wrap">
              <table class="ui-table">
                <thead>
                  <tr>
                    <th>{{ 'common.date' | tx }}</th>
                    <th>{{ 'platform.action' | tx }}</th>
                    <th>{{ 'common.result' | tx }}</th>
                    <th>{{ 'platform.user' | tx }}</th>
                    <th>{{ 'common.company' | tx }}</th>
                    <th>IP</th>
                    <th>{{ 'platform.trace' | tx }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of p.items; track $index) {
                    <tr>
                      <td class="whitespace-nowrap">{{ r.date | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                      <td>{{ text(r.action) }}</td>
                      <td>{{ r.result }}</td>
                      <td>{{ r.userEmail ?? ('platform.system' | tx) }}</td>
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
            <span>{{ 'common.page' | tx: { pageNumber: (p.pageNumber) } }}</span>
            <div class="flex gap-1">
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.pageNumber <= 1"
                (click)="irA(p.pageNumber - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />{{ 'common.previous' | tx }}</button
              ><button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="!p.nextHas"
                (click)="irA(p.pageNumber + 1)"
              >
                {{ 'common.next' | tx }}<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        }
      } @else if (events(); as p) {
        @if (p.items.length === 0) {
          <div class="ui-empty">{{ 'platform.noEventsThoseFilters' | tx }}</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>{{ 'common.date' | tx }}</th>
                  <th>{{ 'platform.source' | tx }}</th>
                  <th>{{ 'common.type' | tx }}</th>
                  <th>{{ 'platform.path' | tx }}</th>
                  <th>{{ 'common.status' | tx }}</th>
                  <th class="is-num">ms</th>
                  <th>{{ 'platform.message' | tx }}</th>
                  <th>{{ 'platform.trace' | tx }}</th>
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
          <span>{{ 'common.page' | tx: { pageNumber: (p.pageNumber) } }}</span>
          <div class="flex gap-1">
            <button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="p.pageNumber <= 1"
              (click)="irA(p.pageNumber - 1)"
            >
              <app-icon name="chevron-left" [size]="16" />{{ 'common.previous' | tx }}</button
            ><button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="!p.nextHas"
              (click)="irA(p.pageNumber + 1)"
            >
              {{ 'common.next' | tx }}<app-icon name="chevron-right" [size]="16" />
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
      this.error.set(tx('common.fromDateMustBeforeDate'));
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
      this.error.set(errorMessage(e, tx('platform.weCouldNotSearchCheck')));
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
