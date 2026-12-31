import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import {
  ACTION_GROUPS,
  AuditPage,
  AuditRecord,
  ACTION_TEXT,
  auditReference,
} from '../../../../core/models/audit.model';
import { CompanyUserSummary } from '../../../../core/models/security.model';
import { AuditApi } from '../../../../core/services/api/audit.api';
import { SecurityApi } from '../../../../core/services/api/security.api';
import { downloadText, timeBrand } from '../../../../core/utils/files';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday, addDays } from '../../../../core/utils/dates';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Registros por página. */
const SIZE = 25;

/**
 * Actividad de la empresa (Seguridad): quién emitió, anuló, cambió series, datos o accesos, y los intentos sin
 * permiso. Solo lectura. La API pide confirmar la identidad (lo resuelve `authInterceptor`), limita la consulta a la
 * empresa activa y a 93 días, y no muestra la IP de las personas.
 */
@Component({
  selector: 'app-company-activity',
  imports: [TxPipe, DatePipe, ReactiveFormsModule, DatePickerComponent, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="activity-company-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="activity-company-title">{{ 'security.companyActivity' | tx }}</h2>
          <div class="ui-card-subtitle">
            {{ 'security.whatWasDoneWhoDid' | tx }}
          </div>
        </div>
      </div>

      <form
        class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-2 lg:grid-cols-6"
        [formGroup]="filters"
        (ngSubmit)="search()"
      >
        <div class="ui-field">
          <label class="ui-label" for="activity-type">{{ 'security.whatSearch' | tx }}</label>
          <select id="activity-type" class="ui-select" formControlName="action">
            <option value="">{{ 'security.allActivity' | tx }}</option>
            @for (group of groups; track group.value) {
              <option [value]="group.value">{{ group.text }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="activity-user">{{ 'security.who' | tx }}</label>
          <select id="activity-user" class="ui-select" formControlName="userId">
            <option value="">{{ 'security.everyone' | tx }}</option>
            @for (u of users(); track u.publicId) {
              <option [value]="u.publicId">{{ u.names }} {{ u.paternalSurname }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="activity-result">{{ 'common.result' | tx }}</label>
          <select id="activity-result" class="ui-select" formControlName="result">
            <option value="">{{ 'common.all' | tx }}</option>
            <option value="success">{{ 'common.successful' | tx }}</option>
            <option value="denied">{{ 'security.noPermission' | tx }}</option>
            <option value="failed">{{ 'security.notCompleted' | tx }}</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="activity-from">{{ 'common.from' | tx }}</label>
          <app-date-picker
            inputId="activity-from"
            formControlName="from"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="activity-until">{{ 'common.to' | tx }}</label>
          <app-date-picker
            inputId="activity-until"
            formControlName="until"
            [maxDate]="today"
            [clearable]="false"
          />
        </div>
        <div class="flex items-end gap-2">
          <button type="submit" class="ui-btn ui-btn-primary flex-1" [disabled]="loading()">
            <app-icon name="search" [size]="16" />{{ 'common.search' | tx }}
          </button>
          <button
            type="button"
            class="ui-btn ui-btn-ghost"
            [title]="'security.downloadActivityTheseFiltersExcel' | tx"
            [attr.aria-label]="'security.downloadExcel' | tx"
            [disabled]="loading() || exporting()"
            (click)="exportFile()"
          >
            <app-icon
              [name]="exporting() ? 'loader-circle' : 'download'"
              [size]="16"
              [class.ui-spin]="exporting()"
            />
          </button>
        </div>
      </form>

      @if (loading()) {
        <div class="ui-empty">
          <app-icon name="loader-circle" [size]="20" class="ui-spin" />{{ 'common.loadingActivity' | tx }}
        </div>
      } @else if (error(); as message) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="load()">
              {{ 'common.retry' | tx }}
            </button>
          </div>
        </div>
      } @else if (page(); as p) {
        @if (p.items.length === 0) {
          <div class="ui-empty">{{ 'security.thereNoActivityThoseFilters' | tx }}</div>
        } @else {
          <ul class="m-0 flex list-none flex-col p-0">
            @for (record of p.items; track $index) {
              <li
                class="flex items-start gap-3 border-b border-line px-[1.15rem] py-3 last:border-b-0"
              >
                <span
                  class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full"
                  [class]="
                    record.result === 'success'
                      ? 'bg-surface-2 text-muted'
                      : 'bg-warn-bg text-warn'
                  "
                  ><app-icon
                    [name]="record.result === 'success' ? 'circle-check' : 'shield-alert'"
                    [size]="16"
                /></span>
                <div class="min-w-0 flex-1">
                  <span class="block break-words"
                    >{{ description(record) }}
                    @if (reference(record); as ref) {
                      <strong class="font-medium">{{ ref }}</strong>
                    }
                  </span>
                  <span class="text-xs break-words text-dim">
                    {{ record.date | date: 'dd/MM/yyyy HH:mm' }}
                    · {{ record.userEmail ?? ('security.automaticProcess' | tx) }}
                    @if (record.result === 'denied') {
                      {{ 'security.noPermission2' | tx }}
                    } @else if (record.result === 'failed') {
                      {{ 'security.notCompleted2' | tx }}
                    }
                  </span>
                </div>
              </li>
            }
          </ul>
          <div class="ui-pager">
            <span>{{ 'common.page' | tx: { pageNumber: (p.pageNumber) } }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="ui-btn ui-btn-ghost ui-btn-sm"
                [disabled]="p.pageNumber <= 1"
                (click)="irA(p.pageNumber - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />{{ 'common.previous' | tx }}
              </button>
              <button
                type="button"
                class="ui-btn ui-btn-ghost ui-btn-sm"
                [disabled]="!p.nextHas"
                (click)="irA(p.pageNumber + 1)"
              >
                {{ 'common.next' | tx }}<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyActivityComponent {
  private readonly api = inject(AuditApi);
  private readonly security = inject(SecurityApi);
  protected readonly users = signal<CompanyUserSummary[]>([]);
  protected readonly exporting = signal(false);

  protected readonly groups = ACTION_GROUPS;
  protected readonly today = peruToday();
  protected readonly filters = inject(NonNullableFormBuilder).group({
    action: '',
    userId: '',
    result: '',
    from: addDays(this.today, -7),
    until: this.today,
  });

  protected readonly page = signal<AuditPage<AuditRecord> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private pageNumber = 1;

  constructor() {
    this.load();
    // Para filtrar por persona; si no se pueden listar, el filtro queda solo con "Todas".
    this.security
      .users()
      .subscribe({ next: (u) => this.users.set(u), error: () => undefined });
  }

  protected reference(record: AuditRecord): string {
    return auditReference(record);
  }

  /** Descarga en CSV (Excel) hasta 1 000 registros con los filtros actuales. */
  protected exportFile(): void {
    const rows: AuditRecord[] = [];
    this.exporting.set(true);
    const page = (number: number) => {
      this.api.activity({ ...this.query(), pageNumber: number, size: 100 }).subscribe({
        next: (p) => {
          rows.push(...p.items);
          if (p.nextHas && number < 10) {
            page(number + 1);
            return;
          }
          this.exporting.set(false);
          const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
          const lines = rows.map((r) =>
            [
              new Date(r.date).toLocaleString('es-PE'),
              r.userEmail ?? tx('security.automaticProcess'),
              this.description(r),
              this.reference(r),
              r.result === 'success'
                ? tx('common.successful')
                : r.result === 'denied'
                  ? tx('security.noPermission')
                  : tx('security.notCompleted'),
            ]
              .map(cell)
              .join(';'),
          );
          downloadText(
            tx('security.activityCsv', { timeBrand: timeBrand() }),
            '\uFEFF' + tx('extra.dateWhoActionDetailResult') + '\r\n' + lines.join('\r\n'),
          );
        },
        error: (error: unknown) => {
          this.exporting.set(false);
          this.error.set(errorMessage(error, tx('security.weCouldNotDownloadActivity')));
        },
      });
    };
    page(1);
  }

  /** Filtros de la consulta (días completos en hora de Perú). */
  private query() {
    const { action, userId, result, from, until } = this.filters.getRawValue();
    return {
      action,
      userId,
      result,
      from: from ? `${from}T05:00:00Z` : null,
      until: until ? `${addDays(until, 1)}T05:00:00Z` : null,
    };
  }

  protected search(): void {
    this.pageNumber = 1;
    this.load();
  }

  protected irA(number: number): void {
    this.pageNumber = number;
    this.load();
  }

  protected description(record: AuditRecord): string {
    return ACTION_TEXT[record.action] ?? record.action;
  }

  protected load(): void {
    const { from, until } = this.filters.getRawValue();
    if (from && until && from > until) {
      this.error.set(tx('common.fromDateMustBeforeDate'));
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .activity({
        // Días completos en hora de Perú (UTC−5): de 00:00 de "desde" a 00:00 del día siguiente a "hasta".
        ...this.query(),
        pageNumber: this.pageNumber,
        size: SIZE,
      })
      .subscribe({
        next: (page) => {
          this.page.set(page);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(errorMessage(error, tx('security.weCouldNotLoadCompany')));
          this.loading.set(false);
        },
      });
  }
}
