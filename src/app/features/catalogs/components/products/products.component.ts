import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PERMISSIONS } from '../../../../core/models/permissions';
import { Product } from '../../../../core/models/product.model';
import { ProductsApi } from '../../../../core/services/api/products.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Catálogo reutilizable de productos y servicios de la empresa activa. */
@Component({
  selector: 'app-products',
  imports: [TxPipe, DatePipe, DecimalPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './products.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsComponent {
  private readonly api = inject(ProductsApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly canEdit = computed(() => this.auth.hasPermission(PERMISSIONS.productsEdit));
  protected readonly products = signal<Product[]>([]);
  protected readonly search = signal('');
  /** Filtros: afectación del IGV y estado (todos, activos o desactivados). */
  protected readonly affectation = signal('');
  protected readonly status = signal<'' | 'active' | 'inactive'>('');
  protected readonly visibles = computed(() =>
    this.products().filter(
      (p) => !this.status() || (this.status() === 'active' ? p.active : !p.active),
    ),
  );
  protected readonly affectations: Record<string, string> = {
    '1': 'Gravado',
    '2': 'Exonerado',
    '3': 'Inafecto',
  };
  protected readonly isOpen = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(30)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    unitOfMeasure: ['NIU', Validators.required],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
    currency: ['PEN', Validators.required],
    igvAffectationType: ['10', Validators.required],
    icbperTaxable: false,
    sunatProductCode: ['', Validators.pattern(/^$|^\d{8}$/)],
  });

  constructor() {
    this.reload();
  }
  protected reload(): void {
    this.api
      .search({
        search: this.search(),
        includeInactive: true,
        page: 1,
        size: 100,
        igvAffectationType: this.affectation(),
      })
      .subscribe({
        next: (p) => {
          this.products.set(p.items);
          this.error.set(null);
        },
        error: (e) => this.error.set(errorMessage(e, tx('catalogs.weCouldNotLoadProducts'))),
      });
  }
  protected filter(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.reload();
  }

  protected filterAffectation(event: Event): void {
    this.affectation.set((event.target as HTMLSelectElement).value);
    this.reload();
  }

  protected filterStatus(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as '' | 'active' | 'inactive');
  }
  protected open(product: Product | null): void {
    this.editing.set(product);
    this.form.reset({
      code: product?.code ?? '',
      description: product?.description ?? '',
      unitOfMeasure: product?.unitOfMeasure ?? 'NIU',
      unitPrice: product?.unitPrice ?? 0,
      currency: product?.currency ?? 'PEN',
      igvAffectationType: product?.igvAffectationType ?? '10',
      icbperTaxable: product?.icbperTaxable ?? false,
      sunatProductCode: product?.sunatProductCode ?? '',
    });
    this.isOpen.set(true);
  }
  protected async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    const data = {
      ...this.form.getRawValue(),
      code: this.form.controls.code.value.trim(),
      description: this.form.controls.description.value.trim(),
      sunatProductCode: this.form.controls.sunatProductCode.value.trim() || null,
    };
    const current = this.editing();
    if (
      !(await this.confirm.ask({
        title: current ? tx('catalogs.saveProductChanges') : tx('catalogs.registerProduct2'),
        message: tx('catalogs.willSaved', { description: data.description }),
        accept: current ? tx('common.yesSave') : tx('common.yesRegister'),
      }))
    )
      return;
    this.saving.set(true);
    (current ? this.api.update(current.publicId, data) : this.api.create(data)).subscribe({
      next: () => {
        this.saving.set(false);
        this.isOpen.set(false);
        this.toast.show(tx('catalogs.productSaved'), 'ok');
        this.reload();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }
  protected async changeStatus(product: Product): Promise<void> {
    const active = !product.active;
    if (
      !(await this.confirm.ask({
        title: active ? tx('catalogs.activateProduct') : tx('catalogs.deactivateProduct'),
        message: active
          ? tx('catalogs.productWillAppearAgainWhen', { description: product.description })
          : tx('catalogs.productWillNoLongerAppear', { description: product.description }),
        accept: active ? tx('common.yesActivate') : tx('common.yesDeactivate'),
      }))
    )
      return;
    this.api.changeStatus(product.publicId, active).subscribe({
      next: () => {
        this.toast.show(tx('catalogs.productStatusUpdated'), 'ok');
        this.reload();
      },
      error: (e) => this.toast.show(errorMessage(e), 'err'),
    });
  }
}
