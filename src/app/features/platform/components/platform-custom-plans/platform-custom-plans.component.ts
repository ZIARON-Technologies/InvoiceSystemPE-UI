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

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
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
  imports: [TxPipe, 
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
          <h2 class="ui-card-title" id="custom-requests-title">{{ 'platform.customPlanRequests' | tx }}</h2>
          <div class="ui-card-subtitle">
            {{ 'platform.whatEachAccountAskedIts' | tx }}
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
              {{ 'platform.asksCompaniesUsersDocumentsPer' | tx: { companies: (s.request.companies), users: (s.request.users), monthlyDocuments: (s.request.monthlyDocuments), requiresApi: (s.request.requiresApi ? ('platform.api' | tx) : '') } }}
            </p>
            @if (s.request.detail) {
              <p class="m-0 text-sm break-words text-muted">“{{ s.request.detail }}”</p>
            }
            @if (s.currentProposal; as p) {
              <p class="m-0 text-sm">
                {{ 'platform.proposalVExpires' | tx: { version: (p.version), currency: (p.currency), price: (p.price | number: '1.2-2'), cycle: (p.cycle === 'Annual' ? ('common.perYear' | tx) : ('common.perMonth' | tx)), basePlanName: (p.basePlanName), expiresAt: (p.expiresAt | date: 'dd/MM/yyyy'), acceptedAt: (p.acceptedAt ? ('platform.accepted' | tx) : '') } }}
              </p>
            }
            @if (s.request.closingReason) {
              <p class="m-0 text-sm text-muted">{{ 'common.closed' | tx: { closingReason: (s.request.closingReason) } }}</p>
            }
          </div>
          @if (canConfigure() && isOpen(s)) {
            <div class="flex shrink-0 gap-2">
              <button
                class="ui-btn ui-btn-primary ui-btn-sm"
                type="button"
                (click)="openProposal(s)"
              >
                {{ s.currentProposal ? ('platform.newVersion' | tx) : 'Proponer' }}
              </button>
              <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="openClosing(s)">
                {{ 'common.close' | tx }}
              </button>
            </div>
          }
        </article>
      } @empty {
        <div class="ui-empty">{{ 'platform.thereAreNoRequests' | tx }}</div>
      }
      @if (hasMore()) {
        <div class="ui-pager">
          <span></span>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="load(true)">
            {{ 'platform.showOlder' | tx }}
          </button>
        </div>
      }
    </section>

    <app-modal
      [(isOpen)]="proposalModal"
      [title]="'extra.customPlanProposal' | tx"
      [subtitle]="'extra.leaveLimitEmptyMakeUnlimited2' | tx"
      width="lg"
    >
      <form
        class="grid gap-3 sm:grid-cols-2"
        [formGroup]="form"
        (ngSubmit)="propose()"
        id="form-proposal"
      >
        <div class="ui-field">
          <label class="ui-label" for="pp-base">{{ 'platform.basePlan' | tx }}</label>
          <select id="pp-base" class="ui-select" formControlName="basePlanCode">
            @for (p of paymentPlans(); track p.code) {
              <option [value]="p.code">{{ p.name }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-cycle">{{ 'platform.cycle' | tx }}</label>
          <select id="pp-cycle" class="ui-select" formControlName="cycle">
            <option value="Monthly">{{ 'common.monthly' | tx }}</option>
            <option value="Annual">{{ 'common.annual' | tx }}</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-price">{{ 'platform.priceS' | tx }}</label>
          <input
            id="pp-price"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="price"
            (blur)="form.controls.price.setValue(format(form.controls.price.value))"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-renov">{{ 'platform.renewalPriceOptional' | tx }}</label>
          <input
            id="pp-renov"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="renewalPrice"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-emp">{{ 'common.companies' | tx }}</label>
          <input id="pp-emp" class="ui-input" inputmode="numeric" formControlName="maxCompanies" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-usu">{{ 'common.users' | tx }}</label>
          <input id="pp-usu" class="ui-input" inputmode="numeric" formControlName="maxUsers" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-cpe">{{ 'platform.documentsPerMonth' | tx }}</label>
          <input
            id="pp-cpe"
            class="ui-input"
            inputmode="numeric"
            formControlName="maxDocuments"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-expires">{{ 'common.expires' | tx }}</label>
          <app-date-picker
            inputId="pp-expires"
            formControlName="expiresAt"
            [minDate]="today"
            [clearable]="false"
          />
        </div>
        <label class="ui-check sm:col-span-2"
          ><input type="checkbox" formControlName="allowsApi" />{{ 'platform.includesPublicApi' | tx }}</label
        >
        <div class="ui-field sm:col-span-2">
          <label class="ui-label" for="pp-cond">{{ 'platform.terms' | tx }}</label>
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
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-proposal"
          [disabled]="busy()"
        >
          <app-icon name="send" [size]="16" />{{ 'platform.publishProposal' | tx }}
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="closingModal"
      [title]="'extra.closeRequest' | tx"
      [subtitle]="'extra.customerWillSeeReason' | tx"
    >
      <div class="ui-field">
        <label class="ui-label" for="pp-reason">{{ 'common.reason' | tx }}</label>
        <textarea id="pp-reason" class="ui-input min-h-20" maxlength="500" #reason></textarea>
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="closingModal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy()"
          (click)="close(reason.value)"
        >
          {{ 'platform.closeRequest' | tx }}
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
      required: tx('platform.enterTermsCustomerWillSee'),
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
      error: (e) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadRequests'))),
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
      this.errorModal.set(tx('platform.checkBasePlanPriceGreater'));
      return;
    }
    const ok = await this.confirm.ask({
      title: tx('platform.publishProposal2'),
      message: tx('platform.willSeeSUntilPrevious', { account: s.account, toFixed: price.toFixed(2), cycle: f.cycle === 'Annual' ? tx('common.perYear') : tx('common.perMonth'), join: f.expiresAt.split('-').reverse().join('/') }),
      accept: tx('platform.yesPublish'),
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
          this.toast.show(tx('platform.proposalPublished'), 'ok');
          this.load(false);
        },
        error: (e) => {
          this.busy.set(false);
          if (!applyErrorsApi(this.form, e)) {
            this.errorModal.set(errorMessage(e, tx('platform.couldNotPublished')));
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
      this.toast.show(tx('platform.enterReason'), 'err');
      return;
    }
    const ok = await this.confirm.ask({
      title: tx('platform.closeRequest2'),
      message: tx('platform.requestWillClosedWillNo', { account: s.account }),
      accept: tx('platform.yesClose'),
      danger: true,
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.closeRequest(s.request.id, reason.trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.closingModal.set(false);
        this.toast.show(tx('platform.requestClosed'), 'ok');
        this.load(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.show(errorMessage(e), 'err');
      },
    });
  }
}
