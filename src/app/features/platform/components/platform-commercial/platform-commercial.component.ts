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
  imports: [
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
          required: 'Completa este campo.',
          maxlength: 'Es demasiado largo.',
          pattern: 'Revisa el formato.',
        })
      : null;
  }

  protected format(control: { setValue(v: string): void; value: string }): void {
    control.setValue(formatNumber(control.value));
  }

  private load(): void {
    this.error.set(null);
    const error = (e: unknown) => this.error.set(errorMessage(e, 'No pudimos cargar los datos.'));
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
      this.errorModal.set(errorMessage(e, 'No se pudo guardar.'));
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
      title: `¿Guardar el plan ${f.name}?`,
      message:
        'Las órdenes y períodos ya contratados conservan sus condiciones; el cambio vale para nuevas contrataciones.',
      accept: 'Sí, guardar',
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
            this.finish(this.modalPlan, 'Plan guardado.');
            return;
          }
          // Guardar el plan cambia su versión: se lee la nueva antes de reemplazar los beneficios.
          this.api.plans().subscribe({
            next: (plans) => {
              const version = plans.find((x) => x.code === p.code)?.version ?? null;
              this.api.updateBenefits(p.code, benefits, version).subscribe({
                next: () => this.finish(this.modalPlan, 'Plan y beneficios guardados.'),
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
      this.errorModal.set('Revisa el código y un porcentaje entre 0 y 100.');
      return;
    }
    const duration = f.typeDuration === 'forever' ? null : integer(f.duration);
    const ok = await this.confirm.ask({
      title: `¿Crear el cupón ${f.code.trim().toUpperCase()}?`,
      message: `Descuento de ${percentage}% ${
        f.typeDuration === 'forever'
          ? 'mientras dure la suscripción'
          : `por ${duration} ${f.typeDuration === 'months' ? 'mes(es)' : 'día(s)'}`
      }${f.planCode ? ` en el plan ${f.planCode}` : ''}.`,
      accept: 'Sí, crear',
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
        next: () => this.finish(this.couponModal, 'Cupón creado.'),
        error: (e) => this.failure(this.couponForm, e),
      });
  }

  protected async deactivateCoupon(c: Coupon): Promise<void> {
    const ok = await this.confirm.ask({
      title: `¿Desactivar el cupón ${c.code}?`,
      message: 'Ya no se podrá usar en nuevas órdenes. Los descuentos ya aplicados se conservan.',
      accept: 'Sí, desactivar',
      danger: true,
    });
    if (!ok) return;
    this.api.deactivateCoupon(c.publicId).subscribe({
      next: () => {
        this.toast.show('Cupón desactivado.', 'ok');
        this.load();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }

  protected couponDuration(c: Coupon): string {
    if (c.durationMonths) return `${c.durationMonths} mes(es)`;
    if (c.durationDays) return `${c.durationDays} día(s)`;
    return 'Sin límite';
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
      title: '¿Agregar la cuenta de destino?',
      message: `${entity?.name ?? f.entityCode} · ${f.accountNumber.trim()} a nombre de ${f.holder.trim()}. Se ofrecerá a los clientes para pagar por transferencia.`,
      accept: 'Sí, agregar',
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
        next: () => this.finish(this.destinationModal, 'Cuenta de destino agregada.'),
        error: (e) => this.failure(this.destinationForm, e),
      });
  }

  protected async deactivateDestination(d: TransferDestination): Promise<void> {
    const ok = await this.confirm.ask({
      title: '¿Desactivar la cuenta de destino?',
      message: `${d.entity} · ${d.accountNumber}. No se ofrecerá para pagos nuevos; las constancias ya enviadas se pueden revisar.`,
      accept: 'Sí, desactivar',
      danger: true,
    });
    if (!ok) return;
    this.api.deactivateDestination(d.publicId).subscribe({
      next: () => {
        this.toast.show('Cuenta de destino desactivada.', 'ok');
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
      title: edited ? `¿Guardar ${f.name.trim()}?` : `¿Registrar ${f.name.trim()}?`,
      message: edited
        ? 'El código no cambia. Una entidad inactiva no se ofrece para nuevas cuentas de destino.'
        : 'El código no se podrá cambiar después. Evita registrar el mismo banco con otro código.',
      accept: 'Sí, guardar',
    });
    if (!ok) return;
    this.busy.set(true);
    const request = edited
      ? this.api.updateEntity(edited.publicId, f.name.trim(), f.active)
      : this.api.createEntity(f.code.trim().toUpperCase(), f.name.trim());
    request.subscribe({
      next: () => this.finish(this.entityModal, 'Entidad guardada.'),
      error: (e) => this.failure(this.entityForm, e),
    });
  }
}
