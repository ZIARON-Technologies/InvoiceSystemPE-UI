import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import {
  Customer,
  Page,
  SHORT_DOCUMENT_TYPE,
  DOCUMENT_TYPES,
} from '../../../../core/models/customer.model';
import { PERMISSIONS } from '../../../../core/models/permissions';
import { CustomersApi } from '../../../../core/services/api/customers.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { validRuc } from '../../../../core/utils/ruc';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
const SIZE = 15;

/** Formato del número según el tipo de documento (las mismas reglas que la API). */
function documentError(type: string, number: string): string | null {
  const n = number.replace(/\s/g, '').toUpperCase();
  if (!n) {
    return tx('common.enterDocumentNumber');
  }
  switch (type) {
    case '6':
      return validRuc(n) ? null : tx('common.rucMustHave11Valid');
    case '1':
      return /^\d{8}$/.test(n) ? null : tx('common.dniMustHave8Digits');
    default:
      return /^[A-Z0-9]{1,12}$/.test(n) ? null : tx('common.enterUp12LettersNumbers');
  }
}

/**
 * Clientes de la empresa activa: búsqueda por documento o nombre, alta, edición y activar/desactivar.
 * Un cliente desactivado no aparece al emitir, pero conserva su historial.
 */
@Component({
  selector: 'app-customers',
  imports: [TxPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './customers.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomersComponent {
  private readonly api = inject(CustomersApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly types = DOCUMENT_TYPES;
  protected readonly shortType = SHORT_DOCUMENT_TYPE;
  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.customersEdit));

  protected readonly search = signal('');
  protected readonly includeInactive = signal(false);
  protected readonly pageNumber = signal(1);
  protected readonly page = signal<Page<Customer> | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly pagesTotal = computed(() => {
    const p = this.page();
    return p ? Math.max(1, Math.ceil(p.total / p.size)) : 1;
  });
  protected readonly range = computed(() => {
    const p = this.page();
    if (!p || p.total === 0) {
      return '';
    }
    const from = (p.pageNumber - 1) * p.size + 1;
    return tx('common.of', { from: from, items: from + p.items.length - 1, total: p.total });
  });

  // Formulario (nuevo o editar)
  protected readonly isOpen = signal(false);
  protected readonly editing = signal<Customer | null>(null);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    documentType: ['6', Validators.required],
    documentNumber: [''],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    address: ['', Validators.maxLength(250)],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.pattern(/^\+?[0-9 ()-]{6,20}$/)],
  });

  private readonly query$ = new Subject<{ wait: number }>();

  constructor() {
    this.query$
      .pipe(
        switchMap(({ wait }) =>
          of(null).pipe(
            debounceTime(wait),
            tap(() => this.loading.set(true)),
            switchMap(() =>
              this.api
                .search({
                  search: this.search(),
                  includeInactive: this.includeInactive(),
                  page: this.pageNumber(),
                  size: SIZE,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.loadError.set(errorMessage(error, tx('catalogs.weCouldNotLoadCustomers')));
                    return of(null);
                  }),
                ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        if (page) {
          this.loadError.set(null);
          this.page.set(page);
        }
      });

    this.reload();
    // Desde el panel ("Nuevo cliente") se llega con el formulario abierto (estado de navegación, sin URL).
    if ((history.state as { newItem?: boolean } | null)?.newItem && this.canEdit()) {
      this.open(null);
    }
  }

  protected reload(wait = 0): void {
    this.query$.next({ wait });
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.pageNumber.set(1);
    this.reload(250);
  }

  protected toggleInactive(event: Event): void {
    this.includeInactive.set((event.target as HTMLInputElement).checked);
    this.pageNumber.set(1);
    this.reload();
  }

  protected irA(page: number): void {
    this.pageNumber.set(Math.min(Math.max(1, page), this.pagesTotal()));
    this.reload();
  }

  protected open(customer: Customer | null): void {
    this.editing.set(customer);
    this.form.reset({
      documentType: customer?.documentType ?? '6',
      documentNumber: customer?.documentNumber ?? '',
      name: customer?.name ?? '',
      address: customer?.address ?? '',
      email: customer?.email ?? '',
      phone: customer?.phone ?? '',
    });
    this.sent.set(false);
    this.errorGeneral.set(null);
    this.isOpen.set(true);
  }

  protected isRuc(): boolean {
    return this.form.controls.documentType.value === '6';
  }

  protected numberError(): string | null {
    const control = this.form.controls.documentNumber;
    if (!(control.touched || this.sent())) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    return documentError(this.form.controls.documentType.value, control.value);
  }

  protected error(field: 'name' | 'address' | 'email' | 'phone'): string | null {
    return fieldError(this.form.controls[field], this.sent(), {
      required: this.isRuc() ? tx('catalogs.enterLegalName') : tx('catalogs.enterFullName'),
      maxlength: tx('common.tooLong'),
      email: tx('catalogs.enterValidEmailExamplePurchasing'),
      pattern: tx('common.enterNumbersOnlyMayStart'),
    });
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    this.errorGeneral.set(null);
    const v = this.form.getRawValue();
    if (
      this.form.invalid ||
      documentError(v.documentType, v.documentNumber) ||
      this.saving()
    ) {
      return;
    }
    const data = {
      documentType: v.documentType,
      documentNumber: v.documentNumber.replace(/\s/g, '').toUpperCase(),
      name: v.name.trim(),
      address: nullOText(v.address),
      email: nullOText(v.email),
      phone: nullOText(v.phone),
    };
    const current = this.editing();
    const confirmed = await this.confirm.ask({
      title: current ? tx('catalogs.saveCustomerChanges') : tx('catalogs.registerCustomer2'),
      message: current
        ? tx('catalogs.detailsWillUpdated', { name: data.name })
        : tx('catalogs.willRegisteredCustomers', { name: data.name, documentNumber: data.documentNumber }),
      accept: current ? tx('common.yesSave') : tx('common.yesRegister'),
    });
    if (!confirmed) {
      return;
    }
    this.saving.set(true);
    (current ? this.api.update(current.publicId, data) : this.api.create(data)).subscribe({
      next: (customer) => {
        this.saving.set(false);
        this.isOpen.set(false);
        this.toast.show(
          current ? tx('catalogs.changesSaved', { name: customer.name }) : tx('catalogs.customerRegistered', { name: customer.name }),
          'ok',
        );
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (!applyErrorsApi(this.form, error)) {
          this.errorGeneral.set(errorMessage(error));
        }
      },
    });
  }

  protected changeStatus(customer: Customer): void {
    this.api.changeStatus(customer.publicId, !customer.active).subscribe({
      next: (updated) => {
        this.toast.show(
          updated.active
            ? tx('catalogs.customerActivated', { name: updated.name })
            : tx('catalogs.customerDeactivatedWillNoLonger', { name: updated.name }),
          'ok',
        );
        this.reload();
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }
}
