import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  CheckoutApi,
  ImmediateProposalQuote,
} from '../../../../core/services/api/checkout.api';
import { AvailablePlan } from '../../../../core/services/api/subscription.api';
import {
  CustomProposal,
  CustomRequest,
} from '../../../../core/services/api/commercial-platform.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { idempotencyNewPassword } from '../../../../core/utils/passwords';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { readNumber } from '../../../../core/utils/numbers';
import { dueDate } from '../../../../core/utils/renewal';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Solicitud del titular con su propuesta vigente (si ZIARON ya respondió). */
interface Row {
  request: CustomRequest;
  proposal: CustomProposal | null;
}

/**
 * "Plan a tu medida": el titular pide límites distintos a los del catálogo, ve la propuesta que le envían y, si la
 * acepta, se crea una orden que paga como cualquier otra (aparece en "Mis órdenes"). Aceptar no cobra ni activa nada.
 *
 * Con un plan pagado vigente, la propuesta aceptada se puede aplicar de dos formas: al terminar el período actual
 * (paga el precio completo del nuevo período) o ahora mismo (paga la diferencia: el precio proporcional de lo que
 * queda del período menos lo no usado del plan actual).
 */
@Component({
  selector: 'app-custom-plan',
  imports: [TxPipe, DatePipe, DecimalPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <section class="ui-card scroll-mt-20" id="custom-plan" aria-labelledby="custom-plan-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="package" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="custom-plan-title">{{ 'subscriptions.needAnotherPlan' | tx }}</h2>
          <div class="ui-card-subtitle">
            {{ 'subscriptions.tellUsHowManyCompanies' | tx }}
          </div>
        </div>
        <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="open()">
          <app-icon name="plus" [size]="15" />{{ 'subscriptions.request' | tx }}
        </button>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      }
      @for (f of rows(); track f.request.id) {
        <article
          class="flex flex-col gap-2 border-b border-line p-[1.15rem] last:border-b-0 md:flex-row"
        >
          <div class="min-w-0 flex-1 text-sm">
            <div class="font-medium">
              {{ 'subscriptions.askedCompaniesUsersDocumentsPer' | tx: { companies: (f.request.companies), users: (f.request.users), monthlyDocuments: (f.request.monthlyDocuments), requiresApi: (f.request.requiresApi ? ('subscriptions.api' | tx) : '') } }}
            </div>
            <div class="text-xs text-dim">{{ f.request.requestedAt | date: 'dd/MM/yyyy' }}</div>
            @if (f.request.closedAt) {
              <p class="m-0 text-muted">{{ 'common.closed' | tx: { closingReason: (f.request.closingReason) } }}</p>
            } @else if (f.request.withdrawnAt) {
              <p class="m-0 text-muted">{{ 'subscriptions.withdrew' | tx }}</p>
            } @else if (f.proposal; as p) {
              <p class="m-0">
                {{ 'subscriptions.wePropose' | tx }} <strong>S/ {{ p.price | number: '1.2-2' }}</strong>
                {{ 'subscriptions.validUntil' | tx: { cycle: (p.cycle === 'Annual' ? ('common.perYear' | tx) : ('common.perMonth' | tx)), maxCompanies: (p.maxCompanies ?? ('subscriptions.unlimitedCompanies' | tx)), maxCompanies2: (p.maxCompanies ? 'companies' : ''), maxUsers: (p.maxUsers ?? ('subscriptions.unlimitedUsers' | tx)), maxUsers2: (p.maxUsers ? 'users' : ''), maxDocuments: (p.maxDocuments ?? ('subscriptions.unlimitedDocuments' | tx)), maxDocuments2: (p.maxDocuments ? ('subscriptions.documentsPerMonth' | tx) : ''), allowsApi: (p.allowsApi ? ('subscriptions.api' | tx) : ''), expiresAt: (p.expiresAt | date: 'dd/MM/yyyy') } }}
              </p>
              <p class="m-0 break-words whitespace-pre-line text-muted">{{ p.terms }}</p>
            } @else {
              <p class="m-0 text-muted">{{ 'subscriptions.weArePreparingProposal' | tx }}</p>
            }
          </div>
          @if (!f.request.closedAt && !f.request.withdrawnAt) {
            <div class="flex shrink-0 flex-wrap gap-2">
              @if (f.proposal; as p) {
                @if (p.acceptedAt && activePlan()) {
                  <button
                    class="ui-btn ui-btn-primary ui-btn-sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="quoteImmediate(f)"
                  >
                    <app-icon name="zap" [size]="15" />{{ 'subscriptions.applyNow' | tx }}
                  </button>
                  <button
                    class="ui-btn ui-btn-ghost ui-btn-sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="accept(p)"
                  >
                    <app-icon name="calendar-clock" [size]="15" />{{ 'subscriptions.whenMyPeriodEnds' | tx }}
                  </button>
                } @else {
                  <button
                    class="ui-btn ui-btn-primary ui-btn-sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="accept(p)"
                  >
                    {{ p.acceptedAt ? ('subscriptions.createOrder' | tx) : ('subscriptions.acceptProposal' | tx) }}
                  </button>
                }
              }
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="busy()"
                (click)="withdraw(f)"
              >
                {{ 'common.withdraw' | tx }}
              </button>
            </div>
          }
        </article>
      }
    </section>

    <app-modal
      [(isOpen)]="immediateModal"
      [title]="'extra.applyProposalNow' | tx"
      [subtitle]="'extra.onlyPayDifferenceRestPeriod' | tx"
      width="md"
    >
      @if (immediate(); as c) {
        <dl class="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm" aria-live="polite">
          <dt class="text-muted">{{ 'subscriptions.customPlanPriceFullCycle' | tx }}</dt>
          <dd class="m-0 text-right">S/ {{ c.cyclePrice | number: '1.2-2' }}</dd>
          <dt class="text-muted">
            {{ 'subscriptions.costRestPeriodUntil' | tx: { periodEnd: (endDate(c.periodEnd)) } }}
          </dt>
          <dd class="m-0 text-right">S/ {{ c.proportionalCost | number: '1.2-2' }}</dd>
          <dt class="text-muted">{{ 'subscriptions.unusedPartCurrentPlan' | tx }}</dt>
          <dd class="m-0 text-right">− S/ {{ c.consumedNotCredit | number: '1.2-2' }}</dd>
          <dt class="border-t border-line pt-2 font-semibold">{{ 'subscriptions.payNow' | tx }}</dt>
          <dd class="m-0 border-t border-line pt-2 text-right font-display text-xl font-semibold">
            S/ {{ c.referentialAmount | number: '1.2-2' }}
          </dd>
        </dl>
        <p class="m-0 mt-3 text-xs text-dim">
          {{ 'subscriptions.whenPeriodEndsCustomPlan' | tx }}
        </p>
      }
      @if (immediateError(); as e) {
        <div class="ui-alert is-err mt-3" role="alert">{{ e }}</div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="immediateModal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy() || !immediate()"
          (click)="createImmediateOrder()"
        >
          <app-icon name="file-check-2" [size]="16" />{{ 'subscriptions.createOrder2' | tx }}
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="modal"
      [title]="'extra.requestCustomPlan' | tx"
      [subtitle]="'extra.noCommitmentWeWillOnly' | tx"
    >
      <form
        class="grid gap-3 sm:grid-cols-3"
        [formGroup]="form"
        (ngSubmit)="request()"
        id="form-custom"
      >
        <div class="ui-field">
          <label class="ui-label" for="me-emp">{{ 'common.companies' | tx }}</label>
          <input id="me-emp" class="ui-input" inputmode="numeric" formControlName="companies" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-usu">{{ 'common.users' | tx }}</label>
          <input id="me-usu" class="ui-input" inputmode="numeric" formControlName="users" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-cpe">{{ 'subscriptions.documentsPerMonthApprox' | tx }}</label>
          <input id="me-cpe" class="ui-input" inputmode="numeric" formControlName="documents" />
        </div>
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="unlimited" />{{ 'subscriptions.iSellLotINeed' | tx }}</label
        >
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="requiresApi" />{{ 'subscriptions.iNeedApiIntegrateMy' | tx }}</label
        >
        <div
          class="rounded-xl border p-3 sm:col-span-3"
          aria-live="polite"
          [class.border-primary]="suggested()"
          [class.bg-primary-soft]="suggested()"
          [class.border-line]="!suggested()"
        >
          @if (suggested(); as p) {
            <p class="m-0 text-sm text-muted">{{ 'subscriptions.coversWhatNeed' | tx }}</p>
            <div class="flex flex-wrap items-center gap-3">
              <strong class="flex-1 text-lg">{{ p.name }}</strong>
              <span class="font-display text-lg font-semibold"
                >{{ 'subscriptions.sPerMonth' | tx: { monthlyPrice: (p.monthlyPrice | number: '1.2-2') } }}</span
              >
              <button
                class="ui-btn ui-btn-primary ui-btn-sm max-sm:w-full"
                type="button"
                (click)="chooseSuggested(p)"
              >
                {{ 'subscriptions.choosePlan' | tx }}
              </button>
            </div>
            <p class="m-0 mt-1 text-xs text-muted">
              {{ 'subscriptions.companiesUsers' | tx: { maxCompanies: (p.maxCompanies ?? ('subscriptions.noLimit' | tx)), maxUsers: (p.maxUsers ?? ('subscriptions.noLimit2' | tx)) } }}
              @if (p.maxMonthlyDocuments) {
                {{ 'subscriptions.documentsPerMonth3' | tx: { maxMonthlyDocuments: (p.maxMonthlyDocuments) } }}
              } @else {
                {{ 'subscriptions.unlimitedDocuments' | tx }}
              }
              {{ p.allowsApi ? ('subscriptions.api2' | tx) : '' }}
            </p>
          } @else {
            <p class="m-0 text-sm">
              <strong>{{ 'subscriptions.noPublishedPlanCoversWhat' | tx }}</strong> {{ 'subscriptions.sendUsRequestWeWill' | tx }}
            </p>
          }
        </div>
        <div class="ui-field sm:col-span-3">
          <label class="ui-label" for="me-det">{{ 'subscriptions.anythingElseWeShouldKnow' | tx }}</label>
          <textarea
            id="me-det"
            class="ui-input min-h-20"
            maxlength="960"
            formControlName="detail"
          ></textarea>
          @if (detailError(); as m) {
            <p class="ui-field-error">{{ m }}</p>
          }
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err sm:col-span-3" role="alert">{{ e }}</div>
        }
      </form>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modal.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-custom"
          [disabled]="busy()"
        >
          <app-icon name="send" [size]="16" />{{ 'subscriptions.sendRequest' | tx }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomPlanComponent {
  private readonly api = inject(CheckoutApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /** Planes publicados, para sugerir el que cubre lo que pide el cliente. */
  readonly plans = input<AvailablePlan[]>([]);
  /** Código del plan actual: no se sugiere. */
  readonly currentPlan = input<string | null>(null);
  /** Hay un plan pagado vigente: la propuesta aceptada puede aplicarse ahora o al terminar el período. */
  readonly activePlan = input(false);
  /** Se creó una orden: la lista de órdenes debe recargarse. */
  readonly createdOrder = output<void>();
  /** El cliente prefiere un plan publicado: la página abre su contratación. */
  readonly choosePlan = output<string>();

  protected readonly rows = signal<Row[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly modal = signal(false);
  protected readonly immediateModal = signal(false);
  protected readonly immediate = signal<ImmediateProposalQuote | null>(null);
  protected readonly immediateError = signal<string | null>(null);
  private immediatePassword = idempotencyNewPassword();
  protected readonly endDate = dueDate;
  private readonly sent = signal(false);
  private password = idempotencyNewPassword();
  /** Una clave por propuesta: repetir tras un corte no crea otra orden. */
  private readonly orderPasswords = new Map<string, string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    companies: ['1'],
    users: ['1'],
    documents: ['500'],
    unlimited: [false],
    requiresApi: [false],
    detail: ['', Validators.maxLength(960)],
  });

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /**
   * El plan publicado más barato que cubre empresas, usuarios, comprobantes y API. Si ninguno alcanza (o pide
   * ilimitado y no hay plan así), no se muestra precio: la solicitud se cotiza a medida.
   */
  protected readonly suggested = computed(() => {
    const v = this.values();
    const companies = readNumber(String(v.companies ?? '')) ?? 0;
    const users = readNumber(String(v.users ?? '')) ?? 0;
    const documents = readNumber(String(v.documents ?? '')) ?? 0;
    const covers = (max: number | null, required: number) =>
      max === null || max >= required;
    return (
      this.plans()
        .filter((p) => p.monthlyPrice > 0 && p.code !== this.currentPlan())
        .filter(
          (p) =>
            covers(p.maxCompanies, companies) &&
            covers(p.maxUsers, users) &&
            (v.unlimited
              ? p.maxMonthlyDocuments === null
              : covers(p.maxMonthlyDocuments, documents)) &&
            (!v.requiresApi || p.allowsApi),
        )
        .sort((a, b) => a.monthlyPrice - b.monthlyPrice)[0] ?? null
    );
  });

  constructor() {
    this.load();
  }

  protected chooseSuggested(p: AvailablePlan): void {
    this.modal.set(false);
    this.choosePlan.emit(p.code);
  }

  protected detailError(): string | null {
    return fieldError(this.form.controls.detail, this.sent(), {
      maxlength: tx('subscriptions.maximum960Characters'),
    });
  }

  private load(): void {
    this.api.customRequests().subscribe({
      next: (list) => {
        this.rows.set(list.map((request) => ({ request, proposal: null })));
        // La propuesta solo existe en las solicitudes abiertas; 404 = todavía no hay.
        for (const s of list.filter((x) => !x.closedAt && !x.withdrawnAt)) {
          this.api.customProposal(s.id).subscribe({
            next: (proposal) =>
              this.rows.update((rows) =>
                rows.map((f) => (f.request.id === s.id ? { ...f, proposal } : f)),
              ),
            error: () => undefined,
          });
        }
      },
      error: (e) => this.error.set(errorMessage(e, tx('subscriptions.weCouldNotLoadRequests'))),
    });
  }

  protected open(): void {
    this.form.reset();
    this.sent.set(false);
    this.errorModal.set(null);
    this.password = idempotencyNewPassword();
    this.modal.set(true);
  }

  protected async request(): Promise<void> {
    this.sent.set(true);
    const f = this.form.getRawValue();
    const companies = readNumber(f.companies);
    const users = readNumber(f.users);
    const documents = readNumber(f.documents);
    if (this.form.invalid || !companies || !users || !documents) {
      this.errorModal.set(tx('subscriptions.enterHowManyCompaniesUsers'));
      return;
    }
    const volume = f.unlimited ? tx('subscriptions.unlimitedDocuments') : tx('subscriptions.documentsPerMonth2', { documents: documents });
    const ok = await this.confirm.ask({
      title: tx('subscriptions.sendRequest2'),
      message: tx('subscriptions.willRequestPlanCompaniesUsers', { companies: companies, users: users, volume: volume, requiresApi: f.requiresApi ? tx('subscriptions.api') : '' }),
      accept: tx('common.yesSend'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .requestCustom({
        companies: Math.trunc(companies),
        users: Math.trunc(users),
        monthlyDocuments: Math.trunc(documents),
        requiresApi: f.requiresApi,
        // "Ilimitados" viaja en el detalle: el modelo guarda un número aproximado.
        detail: nullOText(
          [f.unlimited ? tx('subscriptions.iNeedUnlimitedDocuments') : '', f.detail.trim()]
            .filter(Boolean)
            .join(' '),
        ),
        idempotencyKey: this.password,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modal.set(false);
          this.toast.show(tx('subscriptions.requestSentWeWillLet'), 'ok');
          this.load();
        },
        error: (e) => {
          this.busy.set(false);
          if (!applyErrorsApi(this.form, e)) {
            this.errorModal.set(errorMessage(e, tx('subscriptions.requestCouldNotSent')));
          }
        },
      });
  }

  protected async withdraw(f: Row): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('subscriptions.withdrawRequest'),
      message: tx('subscriptions.willNoLongerAbleAccept'),
      accept: tx('common.yesWithdraw'),
      danger: true,
    });
    if (!ok) return;
    this.api.withdrawCustom(f.request.id).subscribe({
      next: () => {
        this.toast.show(tx('subscriptions.requestWithdrawn'), 'ok');
        this.load();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }

  private orderKey(proposalId: string): string {
    let password = this.orderPasswords.get(proposalId);
    if (!password) {
      password = idempotencyNewPassword();
      this.orderPasswords.set(proposalId, password);
    }
    return password;
  }

  /** Acepta la propuesta (si falta) y crea su orden; el pago se hace desde "Mis órdenes". */
  protected async accept(p: CustomProposal): Promise<void> {
    const onFinish = this.activePlan()
      ? tx('subscriptions.willStartWhenCurrentPeriod')
      : tx('subscriptions.planActivatedOnceWeConfirm');
    const ok = await this.confirm.ask({
      title: p.acceptedAt ? tx('subscriptions.createOrder3') : tx('subscriptions.acceptProposal2'),
      message:
        p.acceptedAt || !this.activePlan()
          ? tx('subscriptions.orderSWillCreatedThese', { toFixed: p.price.toFixed(2), cycle: p.cycle === 'Annual' ? tx('common.perYear') : tx('common.perMonth'), onFinish: onFinish })
          : tx('extra.acceptProposalSThenChoose', { toFixed: p.price.toFixed(2), cycle: p.cycle === 'Annual' ? tx('common.perYear') : tx('common.perMonth') }),
      accept: p.acceptedAt ? tx('subscriptions.yesCreateOrder2') : tx('subscriptions.yesAccept'),
    });
    if (!ok) return;
    this.busy.set(true);
    const createOrder = () =>
      this.api.createProposalOrder(p.id, this.orderKey(p.id)).subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.show(tx('subscriptions.orderCreatedPayFromMy'), 'ok');
          this.createdOrder.emit();
          this.load();
        },
        error: (e) => {
          this.busy.set(false);
          this.toast.show(errorMessage(e, tx('subscriptions.orderCouldNotCreated')), 'err');
          this.load();
        },
      });
    if (p.acceptedAt) {
      createOrder();
      return;
    }
    this.api.acceptProposal(p.id).subscribe({
      next: () => {
        if (!this.activePlan()) {
          createOrder();
          return;
        }
        // Con un plan vigente, el titular elige después si la aplica ahora o al terminar su período.
        this.busy.set(false);
        this.toast.show(tx('subscriptions.proposalAcceptedChooseWhenApply'), 'ok');
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.show(errorMessage(e, tx('subscriptions.proposalCouldNotAccepted')), 'err');
      },
    });
  }

  /** Calcula cuánto costaría aplicar ahora la propuesta aceptada y muestra el desglose. */
  protected quoteImmediate(f: Row): void {
    this.busy.set(true);
    this.immediateError.set(null);
    this.immediate.set(null);
    this.immediatePassword = idempotencyNewPassword();
    this.api.quoteImmediateProposal(f.request.id).subscribe({
      next: (quote) => {
        this.busy.set(false);
        this.immediate.set(quote);
        this.immediateModal.set(true);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.show(errorMessage(e, tx('subscriptions.weCouldNotCalculateAmount')), 'err');
      },
    });
  }

  /** Crea la orden de mejora inmediata con el cálculo mostrado; se paga desde "Mis órdenes". */
  protected async createImmediateOrder(): Promise<void> {
    const c = this.immediate();
    if (!c) return;
    const ok = await this.confirm.ask({
      title: tx('subscriptions.createOrder3'),
      message: tx('extra.willApplyCustomPlanFrom', { toFixed: c.referentialAmount.toFixed(2) }),
      accept: tx('subscriptions.yesCreateOrder'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.immediateError.set(null);
    // La clave se conserva mientras no cambie el cálculo: reintentar devuelve la misma orden.
    this.api.createImmediateProposalOrder(c, this.immediatePassword).subscribe({
      next: () => {
        this.busy.set(false);
        this.immediateModal.set(false);
        this.toast.show(tx('subscriptions.orderCreatedPayFromMy'), 'ok');
        this.createdOrder.emit();
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.immediateError.set(errorMessage(e, tx('subscriptions.orderCouldNotCreated')));
      },
    });
  }
}
