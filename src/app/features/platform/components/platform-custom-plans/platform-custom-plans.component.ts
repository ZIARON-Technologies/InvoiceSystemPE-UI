import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PLATFORM_PERMISSIONS } from '../../../../core/models/permissions';
import { BillingCycle } from '../../../../core/services/api/checkout.api';
import {
  TradePlan,
  TradePlatformApi,
  PlatformCustomRequest,
} from '../../../../core/services/api/commercial-platform.api';
import { PlatformAccessService } from '../../../../core/services/platform/platform-access.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday, addDays } from '../../../../core/utils/dates';
import { applyErrorsApi, fieldError } from '../../../../core/utils/forms';
import { formatNumber, readNumber } from '../../../../core/utils/numbers';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

const LIMIT = 20;

/** Entero o null desde un campo de texto. */
const integer = (value: string): number | null => {
  const n = readNumber(value);
  return n === null ? null : Math.trunc(n);
};

/**
 * Solicitudes de plan a medida: cada una muestra lo que pidió la cuenta y su propuesta vigente. Proponer publica una
 * versión nueva (la anterior queda reemplazada); cerrar termina la solicitud con un motivo. Aceptar y pagar lo hace el
 * cliente desde "Plan y suscripción".
 */
@Component({
  selector: 'app-platform-custom-plans',
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  template: `
    <section class="ui-card" aria-labelledby="custom-requests-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="package" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="custom-requests-title">Solicitudes de plan a medida</h2>
          <div class="ui-card-subtitle">
            Lo que pidió cada cuenta y la propuesta que tiene vigente.
          </div>
        </div>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      }
      @for (s of requests(); track s.request.id) {
        <article
          class="flex flex-col gap-2 border-b border-line p-[1.15rem] md:flex-row md:items-start"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ s.account }}</strong>
              <span class="ui-status is-info">{{ s.status }}</span>
              <span class="text-xs text-dim">{{
                s.request.requestedAt | date: 'dd/MM/yyyy'
              }}</span>
            </div>
            <p class="m-0 text-sm">
              Pide {{ s.request.companies }} empresas, {{ s.request.users }} usuarios,
              {{ s.request.monthlyDocuments }} comprobantes al mes{{
                s.request.requiresApi ? ' y API' : ''
              }}.
            </p>
            @if (s.request.detail) {
              <p class="m-0 text-sm break-words text-muted">“{{ s.request.detail }}”</p>
            }
            @if (s.currentProposal; as p) {
              <p class="m-0 text-sm">
                Propuesta v{{ p.version }}: {{ p.currency }} {{ p.price | number: '1.2-2' }}
                {{ p.cycle === 'Annual' ? 'al año' : 'al mes' }} sobre {{ p.basePlanName }}, vence
                {{ p.expiresAt | date: 'dd/MM/yyyy' }}{{ p.acceptedAt ? ' · aceptada' : '' }}
              </p>
            }
            @if (s.request.closingReason) {
              <p class="m-0 text-sm text-muted">Cerrada: {{ s.request.closingReason }}</p>
            }
          </div>
          @if (canConfigure() && isOpen(s)) {
            <div class="flex shrink-0 gap-2">
              <button
                class="ui-btn ui-btn-primary ui-btn-sm"
                type="button"
                (click)="openProposal(s)"
              >
                {{ s.currentProposal ? 'Nueva versión' : 'Proponer' }}
              </button>
              <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="openClosing(s)">
                Cerrar
              </button>
            </div>
          }
        </article>
      } @empty {
        <div class="ui-empty">No hay solicitudes.</div>
      }
      @if (hasMore()) {
        <div class="ui-pager">
          <span></span>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="load(true)">
            Ver más antiguas
          </button>
        </div>
      }
    </section>

    <app-modal
      [(isOpen)]="proposalModal"
      title="Propuesta de plan a medida"
      subtitle="Deja vacío un límite para que sea ilimitado. El cliente la verá y podrá aceptarla hasta su vencimiento."
      width="lg"
    >
      <form
        class="grid gap-3 sm:grid-cols-2"
        [formGroup]="form"
        (ngSubmit)="propose()"
        id="form-proposal"
      >
        <div class="ui-field">
          <label class="ui-label" for="pp-base">Plan base</label>
          <select id="pp-base" class="ui-select" formControlName="basePlanCode">
            @for (p of paymentPlans(); track p.code) {
              <option [value]="p.code">{{ p.name }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-cycle">Ciclo</label>
          <select id="pp-cycle" class="ui-select" formControlName="cycle">
            <option value="Monthly">Mensual</option>
            <option value="Annual">Anual</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-price">Precio (S/)</label>
          <input
            id="pp-price"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="price"
            (blur)="form.controls.price.setValue(format(form.controls.price.value))"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-renov">Precio de renovación (opcional)</label>
          <input
            id="pp-renov"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="renewalPrice"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-emp">Empresas</label>
          <input id="pp-emp" class="ui-input" inputmode="numeric" formControlName="maxCompanies" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-usu">Usuarios</label>
          <input id="pp-usu" class="ui-input" inputmode="numeric" formControlName="maxUsers" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-cpe">Comprobantes por mes</label>
          <input
            id="pp-cpe"
            class="ui-input"
            inputmode="numeric"
            formControlName="maxDocuments"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-expires">Vence</label>
          <app-date-picker
            inputId="pp-expires"
            formControlName="expiresAt"
            [minDate]="today"
            [clearable]="false"
          />
        </div>
        <label class="ui-check sm:col-span-2"
          ><input type="checkbox" formControlName="allowsApi" />Incluye API pública</label
        >
        <div class="ui-field sm:col-span-2">
          <label class="ui-label" for="pp-cond">Condiciones</label>
          <textarea
            id="pp-cond"
            class="ui-input min-h-24"
            maxlength="2000"
            formControlName="terms"
            [class.is-invalid]="err('terms')"
          ></textarea>
          @if (err('terms'); as m) {
            <p class="ui-field-error">{{ m }}</p>
          }
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err sm:col-span-2" role="alert">{{ e }}</div>
        }
      </form>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="proposalModal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-proposal"
          [disabled]="busy()"
        >
          <app-icon name="send" [size]="16" />Publicar propuesta
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="closingModal"
      title="Cerrar la solicitud"
      subtitle="El cliente verá el motivo."
    >
      <div class="ui-field">
        <label class="ui-label" for="pp-reason">Motivo</label>
        <textarea id="pp-reason" class="ui-input min-h-20" maxlength="500" #reason></textarea>
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="closingModal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy()"
          (click)="close(reason.value)"
        >
          Cerrar solicitud
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformCustomPlansComponent {
  private readonly api = inject(TradePlatformApi);
  private readonly access = inject(PlatformAccessService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly today = peruToday();
  protected readonly requests = signal<PlatformCustomRequest[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly plans = signal<TradePlan[]>([]);
  protected readonly paymentPlans = computed(() => this.plans().filter((p) => p.monthlyPrice > 0));
  protected readonly canConfigure = computed(() =>
    this.access.permissions().has(PLATFORM_PERMISSIONS.paymentsConfigure),
  );
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly proposalModal = signal(false);
  protected readonly closingModal = signal(false);
  private selection: PlatformCustomRequest | null = null;

  protected readonly form = inject(NonNullableFormBuilder).group({
    basePlanCode: [''],
    cycle: ['Monthly' as BillingCycle],
    price: ['0.00'],
    renewalPrice: [''],
    maxCompanies: [''],
    maxUsers: [''],
    maxDocuments: [''],
    allowsApi: [false],
    expiresAt: [addDays(this.today, 15)],
    terms: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  constructor() {
    this.load(false);
    this.api.plans().subscribe({ next: (p) => this.plans.set(p) });
  }

  protected format(value: string): string {
    return formatNumber(value);
  }

  protected err(field: 'terms'): string | null {
    return fieldError(this.form.controls[field], this.sent(), {
      required: 'Escribe las condiciones que verá el cliente.',
    });
  }

  protected isOpen(s: PlatformCustomRequest): boolean {
    return !s.request.closedAt && !s.request.withdrawnAt && !s.currentProposal?.acceptedAt;
  }

  protected load(more: boolean): void {
    const list = this.requests();
    const beforeOf = more && list.length ? list[list.length - 1].request.cursor : 0;
    this.api.customs(beforeOf, LIMIT).subscribe({
      next: (v) => {
        this.requests.set(more ? [...list, ...v] : v);
        this.hasMore.set(v.length === LIMIT);
      },
      error: (e) => this.error.set(errorMessage(e, 'No pudimos cargar las solicitudes.')),
    });
  }

  protected openProposal(s: PlatformCustomRequest): void {
    this.selection = s;
    const base = s.currentProposal?.basePlanCode ?? this.paymentPlans()[0]?.code ?? '';
    this.form.reset({
      basePlanCode: base,
      cycle: s.currentProposal?.cycle ?? 'Monthly',
      price: formatNumber(s.currentProposal?.price ?? 0),
      renewalPrice: s.currentProposal?.renewalPrice?.toString() ?? '',
      maxCompanies: String(s.request.companies),
      maxUsers: String(s.request.users),
      maxDocuments: String(s.request.monthlyDocuments),
      allowsApi: s.request.requiresApi,
      expiresAt: addDays(this.today, 15),
      terms: s.currentProposal?.terms ?? '',
    });
    this.sent.set(false);
    this.errorModal.set(null);
    this.proposalModal.set(true);
  }

  protected async propose(): Promise<void> {
    const s = this.selection;
    this.sent.set(true);
    const f = this.form.getRawValue();
    const price = readNumber(f.price);
    if (!s || this.form.invalid || price === null || price <= 0 || !f.basePlanCode) {
      this.errorModal.set('Revisa el plan base, un precio mayor que cero y las condiciones.');
      return;
    }
    const ok = await this.confirm.ask({
      title: '¿Publicar la propuesta?',
      message: `${s.account} verá S/ ${price.toFixed(2)} ${f.cycle === 'Annual' ? 'al año' : 'al mes'} hasta el ${f.expiresAt.split('-').reverse().join('/')}. Una propuesta anterior queda reemplazada.`,
      accept: 'Sí, publicar',
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .propose(s.request.id, {
        price,
        currency: 'PEN',
        cycle: f.cycle,
        maxCompanies: integer(f.maxCompanies),
        maxUsers: integer(f.maxUsers),
        maxDocuments: integer(f.maxDocuments),
        allowsApi: f.allowsApi,
        terms: f.terms.trim(),
        // Fin del día elegido en hora de Perú.
        expiresAt: `${addDays(f.expiresAt, 1)}T04:59:59Z`,
        basePlanCode: f.basePlanCode,
        renewalPrice: readNumber(f.renewalPrice),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.proposalModal.set(false);
          this.toast.show('Propuesta publicada.', 'ok');
          this.load(false);
        },
        error: (e) => {
          this.busy.set(false);
          if (!applyErrorsApi(this.form, e)) {
            this.errorModal.set(errorMessage(e, 'No se pudo publicar.'));
          }
        },
      });
  }

  protected openClosing(s: PlatformCustomRequest): void {
    this.selection = s;
    this.closingModal.set(true);
  }

  protected async close(reason: string): Promise<void> {
    const s = this.selection;
    if (!s) return;
    if (!reason.trim()) {
      this.toast.show('Escribe el motivo.', 'err');
      return;
    }
    const ok = await this.confirm.ask({
      title: '¿Cerrar la solicitud?',
      message: `La solicitud de ${s.account} se cerrará y ya no podrá aceptar propuestas.`,
      accept: 'Sí, cerrar',
      danger: true,
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.closeRequest(s.request.id, reason.trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.closingModal.set(false);
        this.toast.show('Solicitud cerrada.', 'ok');
        this.load(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.show(errorMessage(e), 'err');
      },
    });
  }
}
