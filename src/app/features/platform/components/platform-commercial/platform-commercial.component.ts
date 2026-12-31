import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PLATFORM_PERMISSIONS } from '../../../../core/models/permissions';
import {
  Coupon,
  TransferDestination,
  FinancialInstitution,
  TradePlan,
  TradePlatformApi,
} from '../../../../core/services/api/commercial-platform.api';
import { PlatformAccessService } from '../../../../core/services/platform/platform-access.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { peruToday, addDays } from '../../../../core/utils/dates';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { formatNumber, readNumber } from '../../../../core/utils/numbers';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
type Tab = 'plans' | 'coupons' | 'destinations' | 'entities';

/** Inicio del día en Perú (UTC−5) expresado en UTC. */
const dayStartUtc = (date: string) => `${date}T05:00:00Z`;
/** Fin del día en Perú expresado en UTC. */
const dayEndUtc = (date: string) => `${addDays(date, 1)}T04:59:59Z`;
/** Entero o null desde un campo de texto. */
const integer = (value: string): number | null => {
  const n = readNumber(value);
  return n === null ? null : Math.trunc(n);
};

/**
 * Configuración comercial: planes y beneficios, cupones, cuentas de destino para transferencias y entidades
 * financieras. Ver exige `plataforma.pagos.consultar`; cambiar, `plataforma.pagos.configurar`. Cada cambio se confirma,
 * se audita y respeta la versión del plan para no pisar el cambio de otro operador.
 */
@Component({
  selector: 'app-platform-commercial',
  imports: [TxPipe, 
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './platform-commercial.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformCommercialComponent {
  private readonly api = inject(TradePlatformApi);
  private readonly access = inject(PlatformAccessService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly today = peruToday();
  protected readonly tab = signal<Tab>('plans');
  protected readonly canConfigure = computed(() =>
    this.access.permissions().has(PLATFORM_PERMISSIONS.paymentsConfigure),
  );
  protected readonly plans = signal<TradePlan[]>([]);
  protected readonly coupons = signal<Coupon[]>([]);
  protected readonly destinations = signal<TransferDestination[]>([]);
  protected readonly entities = signal<FinancialInstitution[]>([]);
  protected readonly activeEntities = computed(() => this.entities().filter((e) => e.active));
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);

  // Plan
  protected readonly modalPlan = signal(false);
  private plan: TradePlan | null = null;
  protected readonly formPlan = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', Validators.maxLength(500)],
    monthlyPrice: ['0.00'],
    annualPrice: ['0.00'],
    maxCompanies: [''],
    maxUsers: [''],
    maxMonthlyDocuments: [''],
    allowsApi: [false],
    active: [true],
    benefits: [''],
  });

  // Cupón
  protected readonly couponModal = signal(false);
  protected readonly couponForm = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(40)]],
    percentage: ['', Validators.required],
    validFrom: [this.today, Validators.required],
    validUntil: [''],
    typeDuration: ['months' as 'months' | 'days' | 'forever'],
    duration: ['1'],
    maxUses: [''],
    planCode: [''],
  });

  // Destino
  protected readonly destinationModal = signal(false);
  protected readonly destinationForm = this.fb.group({
    entityCode: ['', Validators.required],
    holder: ['', [Validators.required, Validators.maxLength(150)]],
    accountNumber: ['', [Validators.required, Validators.maxLength(30)]],
    cci: ['', Validators.pattern(/^\d{20}$/)],
  });

  // Entidad
  protected readonly entityModal = signal(false);
  protected readonly editedEntity = signal<FinancialInstitution | null>(null);
  protected readonly entityForm = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(20)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    active: [true],
  });

  constructor() {
    this.load();
  }

  protected change(tab: Tab): void {
    this.tab.set(tab);
    this.load();
  }

  protected err(form: 'plan' | 'coupon' | 'destination' | 'entity', field: string): string | null {
    const groups: Record<typeof form, FormGroup> = {
      plan: this.formPlan,
      coupon: this.couponForm,
      destination: this.destinationForm,
      entity: this.entityForm,
    };
    const control = groups[form].get(field);
    return control
      ? fieldError(control, this.sent(), {
          required: tx('platform.fillField'),
          maxlength: tx('common.tooLong'),
          pattern: tx('platform.checkFormat'),
        })
      : null;
  }

  protected format(control: { setValue(v: string): void; value: string }): void {
    control.setValue(formatNumber(control.value));
  }

  private load(): void {
    this.error.set(null);
    const error = (e: unknown) => this.error.set(errorMessage(e, tx('platform.weCouldNotLoadData')));
    switch (this.tab()) {
      case 'plans':
        this.api.plans().subscribe({ next: (v) => this.plans.set(v), error });
        break;
      case 'coupons':
        this.api.coupons().subscribe({ next: (v) => this.coupons.set(v), error });
        if (this.plans().length === 0) {
          this.api.plans().subscribe({ next: (v) => this.plans.set(v) });
        }
        break;
      case 'destinations':
        this.api.destinations().subscribe({ next: (v) => this.destinations.set(v), error });
        this.api.entities().subscribe({ next: (v) => this.entities.set(v) });
        break;
      case 'entities':
        this.api.entities().subscribe({ next: (v) => this.entities.set(v), error });
        break;
    }
  }

  private open(modal: { set(v: boolean): void }): void {
    this.sent.set(false);
    this.errorModal.set(null);
    modal.set(true);
  }

  private finish(modal: { set(v: boolean): void }, message: string): void {
    this.busy.set(false);
    modal.set(false);
    this.toast.show(message, 'ok');
    this.load();
  }

  private failure(form: FormGroup, e: unknown): void {
    this.busy.set(false);
    if (!applyErrorsApi(form, e)) {
      this.errorModal.set(errorMessage(e, tx('platform.couldNotSaved')));
    }
  }

  // ---------- Planes ----------
  protected editPlan(p: TradePlan): void {
    this.plan = p;
    this.formPlan.reset({
      name: p.name,
      description: p.description ?? '',
      monthlyPrice: formatNumber(p.monthlyPrice),
      annualPrice: formatNumber(p.annualPrice),
      maxCompanies: p.maxCompanies?.toString() ?? '',
      maxUsers: p.maxUsers?.toString() ?? '',
      maxMonthlyDocuments: p.maxMonthlyDocuments?.toString() ?? '',
      allowsApi: p.allowsApi,
      active: p.active,
      benefits: p.benefits.join('\n'),
    });
    this.open(this.modalPlan);
  }

  protected async savePlan(): Promise<void> {
    const p = this.plan;
    this.sent.set(true);
    if (!p || this.formPlan.invalid) return;
    const f = this.formPlan.getRawValue();
    const benefits = f.benefits
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);
    const ok = await this.confirm.ask({
      title: tx('platform.savePlan', { name: f.name }),
      message:
        tx('extra.ordersPeriodsAlreadySubscribedKeep'),
      accept: tx('common.yesSave'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .updatePlan(p.code, {
        name: f.name.trim(),
        description: f.description.trim(),
        monthlyPrice: readNumber(f.monthlyPrice) ?? 0,
        annualPrice: readNumber(f.annualPrice) ?? 0,
        maxCompanies: integer(f.maxCompanies),
        maxUsers: integer(f.maxUsers),
        maxMonthlyDocuments: integer(f.maxMonthlyDocuments),
        allowsApi: f.allowsApi,
        active: f.active,
        expectedVersion: p.version,
      })
      .subscribe({
        next: () => {
          if (benefits.join('\n') === p.benefits.join('\n')) {
            this.finish(this.modalPlan, tx('platform.planSaved'));
            return;
          }
          // Guardar el plan cambia su versión: se lee la nueva antes de reemplazar los beneficios.
          this.api.plans().subscribe({
            next: (plans) => {
              const version = plans.find((x) => x.code === p.code)?.version ?? null;
              this.api.updateBenefits(p.code, benefits, version).subscribe({
                next: () => this.finish(this.modalPlan, tx('platform.planBenefitsSaved')),
                error: (e) => this.failure(this.formPlan, e),
              });
            },
            error: (e) => this.failure(this.formPlan, e),
          });
        },
        error: (e) => this.failure(this.formPlan, e),
      });
  }

  // ---------- Cupones ----------
  protected newCoupon(): void {
    this.couponForm.reset();
    this.open(this.couponModal);
  }

  protected async saveCoupon(): Promise<void> {
    this.sent.set(true);
    const f = this.couponForm.getRawValue();
    const percentage = readNumber(f.percentage);
    if (this.couponForm.invalid || percentage === null || percentage <= 0 || percentage > 100) {
      this.errorModal.set(tx('platform.checkCodePercentageBetween0'));
      return;
    }
    const duration = f.typeDuration === 'forever' ? null : integer(f.duration);
    const term =
      f.typeDuration === 'forever'
        ? tx('platform.asLongAsSubscriptionLasts')
        : f.typeDuration === 'months'
          ? tx('platform.monthS2', { duration: duration })
          : tx('platform.dayS2', { duration: duration });
    const planNote = f.planCode ? tx('platform.plan', { planCode: f.planCode }) : '';
    const ok = await this.confirm.ask({
      title: tx('platform.createCoupon2', { code: f.code.trim().toUpperCase() }),
      message: tx('platform.discount2', { percentage: percentage, term: term, planNote: planNote }),
      accept: tx('common.yesCreate'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .createCoupon({
        code: f.code.trim().toUpperCase(),
        percentage,
        validFrom: dayStartUtc(f.validFrom),
        validUntil: f.validUntil ? dayEndUtc(f.validUntil) : null,
        durationDays: f.typeDuration === 'days' ? duration : null,
        durationMonths: f.typeDuration === 'months' ? duration : null,
        maxUses: integer(f.maxUses),
        planCode: nullOText(f.planCode),
        publicIdAccount: null,
      })
      .subscribe({
        next: () => this.finish(this.couponModal, tx('platform.couponCreated')),
        error: (e) => this.failure(this.couponForm, e),
      });
  }

  protected async deactivateCoupon(c: Coupon): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('platform.deactivateCoupon', { code: c.code }),
      message: tx('platform.canNoLongerUsedNew'),
      accept: tx('common.yesDeactivate'),
      danger: true,
    });
    if (!ok) return;
    this.api.deactivateCoupon(c.publicId).subscribe({
      next: () => {
        this.toast.show(tx('platform.couponDeactivated'), 'ok');
        this.load();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }

  protected couponDuration(c: Coupon): string {
    if (c.durationMonths) return tx('platform.monthS3', { durationMonths: c.durationMonths });
    if (c.durationDays) return tx('platform.dayS3', { durationDays: c.durationDays });
    return tx('platform.noLimit');
  }

  // ---------- Destinos ----------
  protected newDestination(): void {
    this.destinationForm.reset();
    this.open(this.destinationModal);
  }

  protected async saveDestination(): Promise<void> {
    this.sent.set(true);
    if (this.destinationForm.invalid) return;
    const f = this.destinationForm.getRawValue();
    const entity = this.entities().find((e) => e.code === f.entityCode);
    const ok = await this.confirm.ask({
      title: tx('platform.addDestinationAccount'),
      message: tx('platform.nameWillOfferedCustomersPay', { entityCode: entity?.name ?? f.entityCode, accountNumber: f.accountNumber.trim(), holder: f.holder.trim() }),
      accept: tx('platform.yesAdd'),
    });
    if (!ok) return;
    this.busy.set(true);
    this.api
      .createDestination({
        entityCode: f.entityCode,
        holder: f.holder.trim(),
        currency: 'PEN',
        accountNumber: f.accountNumber.trim(),
        cci: nullOText(f.cci),
      })
      .subscribe({
        next: () => this.finish(this.destinationModal, tx('platform.destinationAccountAdded')),
        error: (e) => this.failure(this.destinationForm, e),
      });
  }

  protected async deactivateDestination(d: TransferDestination): Promise<void> {
    const ok = await this.confirm.ask({
      title: tx('platform.deactivateDestinationAccount'),
      message: tx('extra.willNotOfferedNewPayments', { entity: d.entity, accountNumber: d.accountNumber }),
      accept: tx('common.yesDeactivate'),
      danger: true,
    });
    if (!ok) return;
    this.api.deactivateDestination(d.publicId).subscribe({
      next: () => {
        this.toast.show(tx('platform.destinationAccountDeactivated'), 'ok');
        this.load();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }

  // ---------- Entidades ----------
  protected newEntity(): void {
    this.editedEntity.set(null);
    this.entityForm.reset();
    this.entityForm.controls.code.enable();
    this.open(this.entityModal);
  }

  protected editEntity(e: FinancialInstitution): void {
    this.editedEntity.set(e);
    this.entityForm.reset({ code: e.code, name: e.name, active: e.active });
    this.entityForm.controls.code.disable();
    this.open(this.entityModal);
  }

  protected async saveEntity(): Promise<void> {
    this.sent.set(true);
    if (this.entityForm.invalid) return;
    const f = this.entityForm.getRawValue();
    const edited = this.editedEntity();
    const ok = await this.confirm.ask({
      title: edited ? tx('platform.save', { name: f.name.trim() }) : tx('platform.register', { name: f.name.trim() }),
      message: edited
        ? tx('platform.codeDoesNotChangeInactive')
        : tx('platform.codeCannotChangedLaterAvoid'),
      accept: tx('common.yesSave'),
    });
    if (!ok) return;
    this.busy.set(true);
    const request = edited
      ? this.api.updateEntity(edited.publicId, f.name.trim(), f.active)
      : this.api.createEntity(f.code.trim().toUpperCase(), f.name.trim());
    request.subscribe({
      next: () => this.finish(this.entityModal, tx('platform.bankSaved')),
      error: (e) => this.failure(this.entityForm, e),
    });
  }
}
