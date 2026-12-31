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
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <section class="ui-card scroll-mt-20" id="custom-plan" aria-labelledby="custom-plan-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="package" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="custom-plan-title">¿Necesitas otro plan?</h2>
          <div class="ui-card-subtitle">
            Cuéntanos cuántas empresas, usuarios y comprobantes necesitas y te enviaremos una
            propuesta.
          </div>
        </div>
        <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="open()">
          <app-icon name="plus" [size]="15" />Solicitar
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
              Pediste {{ f.request.companies }} empresas, {{ f.request.users }} usuarios y
              {{ f.request.monthlyDocuments }} comprobantes al mes{{
                f.request.requiresApi ? ', con API' : ''
              }}
            </div>
            <div class="text-xs text-dim">{{ f.request.requestedAt | date: 'dd/MM/yyyy' }}</div>
            @if (f.request.closedAt) {
              <p class="m-0 text-muted">Cerrada: {{ f.request.closingReason }}</p>
            } @else if (f.request.withdrawnAt) {
              <p class="m-0 text-muted">La retiraste.</p>
            } @else if (f.proposal; as p) {
              <p class="m-0">
                Te proponemos <strong>S/ {{ p.price | number: '1.2-2' }}</strong>
                {{ p.cycle === 'Annual' ? 'al año' : 'al mes' }}:
                {{ p.maxCompanies ?? 'empresas ilimitadas' }} {{ p.maxCompanies ? 'companies' : '' }},
                {{ p.maxUsers ?? 'usuarios ilimitados' }} {{ p.maxUsers ? 'users' : '' }},
                {{ p.maxDocuments ?? 'comprobantes ilimitados' }}
                {{ p.maxDocuments ? 'comprobantes al mes' : ''
                }}{{ p.allowsApi ? ', con API' : '' }}. Válida hasta el
                {{ p.expiresAt | date: 'dd/MM/yyyy' }}.
              </p>
              <p class="m-0 break-words whitespace-pre-line text-muted">{{ p.terms }}</p>
            } @else {
              <p class="m-0 text-muted">Estamos preparando tu propuesta.</p>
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
                    <app-icon name="zap" [size]="15" />Aplicar ahora
                  </button>
                  <button
                    class="ui-btn ui-btn-ghost ui-btn-sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="accept(p)"
                  >
                    <app-icon name="calendar-clock" [size]="15" />Al terminar mi período
                  </button>
                } @else {
                  <button
                    class="ui-btn ui-btn-primary ui-btn-sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="accept(p)"
                  >
                    {{ p.acceptedAt ? 'Crear la orden' : 'Aceptar propuesta' }}
                  </button>
                }
              }
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="busy()"
                (click)="withdraw(f)"
              >
                Retirar
              </button>
            </div>
          }
        </article>
      }
    </section>

    <app-modal
      [(isOpen)]="immediateModal"
      title="Aplicar la propuesta ahora"
      subtitle="Pagas solo la diferencia por lo que queda de tu período. Todavía no se cobra nada."
      width="md"
    >
      @if (immediate(); as c) {
        <dl class="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm" aria-live="polite">
          <dt class="text-muted">Precio del plan a medida (ciclo completo)</dt>
          <dd class="m-0 text-right">S/ {{ c.cyclePrice | number: '1.2-2' }}</dd>
          <dt class="text-muted">
            Costo por lo que queda de tu período (hasta el {{ endDate(c.periodEnd) }})
          </dt>
          <dd class="m-0 text-right">S/ {{ c.proportionalCost | number: '1.2-2' }}</dd>
          <dt class="text-muted">Lo no usado de tu plan actual</dt>
          <dd class="m-0 text-right">− S/ {{ c.consumedNotCredit | number: '1.2-2' }}</dd>
          <dt class="border-t border-line pt-2 font-semibold">A pagar ahora</dt>
          <dd class="m-0 border-t border-line pt-2 text-right font-display text-xl font-semibold">
            S/ {{ c.referentialAmount | number: '1.2-2' }}
          </dd>
        </dl>
        <p class="m-0 mt-3 text-xs text-dim">
          Al terminar el período, el plan a medida se renueva a su precio completo. El cálculo vale
          por unos minutos; si vence, lo calculamos de nuevo.
        </p>
      }
      @if (immediateError(); as e) {
        <div class="ui-alert is-err mt-3" role="alert">{{ e }}</div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="immediateModal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy() || !immediate()"
          (click)="createImmediateOrder()"
        >
          <app-icon name="file-check-2" [size]="16" />Crear orden
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="modal"
      title="Solicitar un plan a medida"
      subtitle="Sin compromiso: solo te enviaremos una propuesta."
    >
      <form
        class="grid gap-3 sm:grid-cols-3"
        [formGroup]="form"
        (ngSubmit)="request()"
        id="form-custom"
      >
        <div class="ui-field">
          <label class="ui-label" for="me-emp">Empresas</label>
          <input id="me-emp" class="ui-input" inputmode="numeric" formControlName="companies" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-usu">Usuarios</label>
          <input id="me-usu" class="ui-input" inputmode="numeric" formControlName="users" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-cpe">Comprobantes al mes (aprox.)</label>
          <input id="me-cpe" class="ui-input" inputmode="numeric" formControlName="documents" />
        </div>
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="unlimited" />Vendo mucho: necesito comprobantes
          ilimitados</label
        >
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="requiresApi" />Necesito la API para integrar mi
          sistema</label
        >
        <div
          class="rounded-xl border p-3 sm:col-span-3"
          aria-live="polite"
          [class.border-primary]="suggested()"
          [class.bg-primary-soft]="suggested()"
          [class.border-line]="!suggested()"
        >
          @if (suggested(); as p) {
            <p class="m-0 text-sm text-muted">Con lo que necesitas te sirve</p>
            <div class="flex flex-wrap items-center gap-3">
              <strong class="flex-1 text-lg">{{ p.name }}</strong>
              <span class="font-display text-lg font-semibold"
                >S/ {{ p.monthlyPrice | number: '1.2-2' }} al mes</span
              >
              <button
                class="ui-btn ui-btn-primary ui-btn-sm max-sm:w-full"
                type="button"
                (click)="chooseSuggested(p)"
              >
                Elegir este plan
              </button>
            </div>
            <p class="m-0 mt-1 text-xs text-muted">
              {{ p.maxCompanies ?? 'Sin límite de' }} empresas ·
              {{ p.maxUsers ?? 'sin límite de' }} usuarios ·
              @if (p.maxMonthlyDocuments) {
                {{ p.maxMonthlyDocuments }} comprobantes al mes
              } @else {
                comprobantes ilimitados
              }
              {{ p.allowsApi ? '· con API' : '' }}
            </p>
          } @else {
            <p class="m-0 text-sm">
              <strong>Ningún plan publicado cubre lo que necesitas.</strong> Envíanos la solicitud y
              te respondemos a la brevedad con una propuesta a tu medida.
            </p>
          }
        </div>
        <div class="ui-field sm:col-span-3">
          <label class="ui-label" for="me-det">Algo más que debamos saber (opcional)</label>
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
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-custom"
          [disabled]="busy()"
        >
          <app-icon name="send" [size]="16" />Enviar solicitud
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
      maxlength: 'Máximo 960 caracteres.',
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
      error: (e) => this.error.set(errorMessage(e, 'No pudimos cargar tus solicitudes.')),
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
      this.errorModal.set('Escribe cuántas empresas, usuarios y comprobantes necesitas.');
      return;
    }
    const ok = await this.confirm.ask({
      title: '¿Enviar la solicitud?',
      message: `Pedirás un plan para ${companies} empresas, ${users} usuarios y ${f.unlimited ? 'comprobantes ilimitados' : `${documents} comprobantes al mes`}${f.requiresApi ? ', con API' : ''}. No se cobra nada.`,
      accept: 'Sí, enviar',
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
          [f.unlimited ? 'Necesito comprobantes ilimitados.' : '', f.detail.trim()]
            .filter(Boolean)
            .join(' '),
        ),
        idempotencyKey: this.password,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modal.set(false);
          this.toast.show('Solicitud enviada. Te avisaremos con la propuesta.', 'ok');
          this.load();
        },
        error: (e) => {
          this.busy.set(false);
          if (!applyErrorsApi(this.form, e)) {
            this.errorModal.set(errorMessage(e, 'No se pudo enviar la solicitud.'));
          }
        },
      });
  }

  protected async withdraw(f: Row): Promise<void> {
    const ok = await this.confirm.ask({
      title: '¿Retirar la solicitud?',
      message: 'Ya no podrás aceptar su propuesta. Puedes enviar otra cuando quieras.',
      accept: 'Sí, retirar',
      danger: true,
    });
    if (!ok) return;
    this.api.withdrawCustom(f.request.id).subscribe({
      next: () => {
        this.toast.show('Solicitud retirada.', 'ok');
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
      ? ' Empezará cuando termine tu período actual, sin perder días.'
      : ' El plan se activa cuando confirmemos el pago.';
    const ok = await this.confirm.ask({
      title: p.acceptedAt ? '¿Crear la orden?' : '¿Aceptar la propuesta?',
      message:
        p.acceptedAt || !this.activePlan()
          ? `Se creará una orden por S/ ${p.price.toFixed(2)} ${p.cycle === 'Annual' ? 'al año' : 'al mes'} con estas condiciones.${onFinish}`
          : `Aceptas la propuesta de S/ ${p.price.toFixed(2)} ${p.cycle === 'Annual' ? 'al año' : 'al mes'}. Luego eliges si la aplicas ahora o al terminar tu período; aceptar no cobra nada.`,
      accept: p.acceptedAt ? 'Sí, crear orden' : 'Sí, aceptar',
    });
    if (!ok) return;
    this.busy.set(true);
    const createOrder = () =>
      this.api.createProposalOrder(p.id, this.orderKey(p.id)).subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.show('Orden creada. Págala desde "Mis órdenes".', 'ok');
          this.createdOrder.emit();
          this.load();
        },
        error: (e) => {
          this.busy.set(false);
          this.toast.show(errorMessage(e, 'No se pudo crear la orden.'), 'err');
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
        this.toast.show('Propuesta aceptada. Elige cuándo aplicarla.', 'ok');
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.show(errorMessage(e, 'No se pudo aceptar la propuesta.'), 'err');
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
        this.toast.show(errorMessage(e, 'No pudimos calcular el importe.'), 'err');
      },
    });
  }

  /** Crea la orden de mejora inmediata con el cálculo mostrado; se paga desde "Mis órdenes". */
  protected async createImmediateOrder(): Promise<void> {
    const c = this.immediate();
    if (!c) return;
    const ok = await this.confirm.ask({
      title: '¿Crear la orden?',
      message: `Aplicarás el plan a medida desde ahora por S/ ${c.referentialAmount.toFixed(2)}. El cambio se hace cuando confirmemos el pago; crear la orden no cobra nada.`,
      accept: 'Sí, crear la orden',
    });
    if (!ok) return;
    this.busy.set(true);
    this.immediateError.set(null);
    // La clave se conserva mientras no cambie el cálculo: reintentar devuelve la misma orden.
    this.api.createImmediateProposalOrder(c, this.immediatePassword).subscribe({
      next: () => {
        this.busy.set(false);
        this.immediateModal.set(false);
        this.toast.show('Orden creada. Págala desde "Mis órdenes".', 'ok');
        this.createdOrder.emit();
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.immediateError.set(errorMessage(e, 'No se pudo crear la orden.'));
      },
    });
  }
}
