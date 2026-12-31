import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PERMISOS } from '../../../../core/models/permisos';
import { Producto } from '../../../../core/models/producto.model';
import { ProductosApi } from '../../../../core/services/api/productos.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Catálogo reutilizable de productos y servicios de la empresa activa. */
@Component({
  selector: 'app-productos',
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './productos.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductosComponent {
  private readonly api = inject(ProductosApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly puedeEditar = computed(() => this.auth.tienePermiso(PERMISOS.productosEditar));
  protected readonly productos = signal<Producto[]>([]);
  protected readonly buscar = signal('');
  /** Filtros: afectación del IGV y estado (todos, activos o desactivados). */
  protected readonly afectacion = signal('');
  protected readonly estado = signal<'' | 'activos' | 'desactivados'>('');
  protected readonly visibles = computed(() =>
    this.productos().filter(
      (p) => !this.estado() || (this.estado() === 'activos' ? p.activo : !p.activo),
    ),
  );
  protected readonly afectaciones: Record<string, string> = {
    '1': 'Gravado',
    '2': 'Exonerado',
    '3': 'Inafecto',
  };
  protected readonly abierto = signal(false);
  protected readonly editando = signal<Producto | null>(null);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.maxLength(30)]],
    descripcion: ['', [Validators.required, Validators.maxLength(500)]],
    unidadMedida: ['NIU', Validators.required],
    precioUnitario: [0, [Validators.required, Validators.min(0)]],
    moneda: ['PEN', Validators.required],
    tipoAfectacionIgv: ['10', Validators.required],
    afectoIcbper: false,
    codigoProductoSunat: ['', Validators.pattern(/^$|^\d{8}$/)],
  });

  constructor() {
    this.recargar();
  }
  protected recargar(): void {
    this.api
      .buscar({
        buscar: this.buscar(),
        incluirInactivos: true,
        pagina: 1,
        tamano: 100,
        tipoAfectacionIgv: this.afectacion(),
      })
      .subscribe({
        next: (p) => {
          this.productos.set(p.items);
          this.error.set(null);
        },
        error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar los productos.')),
      });
  }
  protected filtrar(event: Event): void {
    this.buscar.set((event.target as HTMLInputElement).value);
    this.recargar();
  }

  protected filtrarAfectacion(event: Event): void {
    this.afectacion.set((event.target as HTMLSelectElement).value);
    this.recargar();
  }

  protected filtrarEstado(event: Event): void {
    this.estado.set((event.target as HTMLSelectElement).value as '' | 'activos' | 'desactivados');
  }
  protected abrir(producto: Producto | null): void {
    this.editando.set(producto);
    this.form.reset({
      codigo: producto?.codigo ?? '',
      descripcion: producto?.descripcion ?? '',
      unidadMedida: producto?.unidadMedida ?? 'NIU',
      precioUnitario: producto?.precioUnitario ?? 0,
      moneda: producto?.moneda ?? 'PEN',
      tipoAfectacionIgv: producto?.tipoAfectacionIgv ?? '10',
      afectoIcbper: producto?.afectoIcbper ?? false,
      codigoProductoSunat: producto?.codigoProductoSunat ?? '',
    });
    this.abierto.set(true);
  }
  protected async guardar(): Promise<void> {
    if (this.form.invalid || this.guardando()) return;
    const datos = {
      ...this.form.getRawValue(),
      codigo: this.form.controls.codigo.value.trim(),
      descripcion: this.form.controls.descripcion.value.trim(),
      codigoProductoSunat: this.form.controls.codigoProductoSunat.value.trim() || null,
    };
    const actual = this.editando();
    if (
      !(await this.confirm.preguntar({
        titulo: actual ? '¿Guardar los cambios del producto?' : '¿Registrar el producto?',
        mensaje: `Se guardará ${datos.descripcion}.`,
        aceptar: actual ? 'Sí, guardar' : 'Sí, registrar',
      }))
    )
      return;
    this.guardando.set(true);
    (actual ? this.api.actualizar(actual.idPublico, datos) : this.api.crear(datos)).subscribe({
      next: () => {
        this.guardando.set(false);
        this.abierto.set(false);
        this.toast.mostrar('Producto guardado.', 'ok');
        this.recargar();
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
  protected async cambiarEstado(producto: Producto): Promise<void> {
    const activo = !producto.activo;
    if (
      !(await this.confirm.preguntar({
        titulo: activo ? '¿Activar el producto?' : '¿Desactivar el producto?',
        mensaje: activo
          ? `El producto ${producto.descripcion} volverá a aparecer al emitir.`
          : `El producto ${producto.descripcion} dejará de aparecer al emitir.`,
        aceptar: activo ? 'Sí, activar' : 'Sí, desactivar',
      }))
    )
      return;
    this.api.cambiarEstado(producto.idPublico, activo).subscribe({
      next: () => {
        this.toast.mostrar('Estado del producto actualizado.', 'ok');
        this.recargar();
      },
      error: (e) => this.toast.mostrar(mensajeDeError(e), 'err'),
    });
  }
}
