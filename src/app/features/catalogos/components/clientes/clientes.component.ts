import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import {
  Cliente,
  Pagina,
  TIPO_DOCUMENTO_CORTO,
  TIPOS_DOCUMENTO,
} from '../../../../core/models/cliente.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { ClientesApi } from '../../../../core/services/api/clientes.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { rucValido } from '../../../../core/utils/ruc';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

const TAMANO = 15;

/** Formato del número según el tipo de documento (las mismas reglas que la API). */
function errorDocumento(tipo: string, numero: string): string | null {
  const n = numero.replace(/\s/g, '').toUpperCase();
  if (!n) {
    return 'Escribe el número de documento.';
  }
  switch (tipo) {
    case '6':
      return rucValido(n) ? null : 'El RUC debe tener 11 dígitos válidos.';
    case '1':
      return /^\d{8}$/.test(n) ? null : 'El DNI debe tener 8 dígitos.';
    default:
      return /^[A-Z0-9]{1,12}$/.test(n) ? null : 'Escribe hasta 12 letras o números.';
  }
}

/**
 * Clientes de la empresa activa: búsqueda por documento o nombre, alta, edición y activar/desactivar.
 * Un cliente desactivado no aparece al emitir, pero conserva su historial.
 */
@Component({
  selector: 'app-clientes',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './clientes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientesComponent {
  private readonly api = inject(ClientesApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly tipos = TIPOS_DOCUMENTO;
  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly puedeEditar = computed(() => this.auth.tienePermiso(PERMISOS.clientesEditar));

  protected readonly buscar = signal('');
  protected readonly incluirInactivos = signal(false);
  protected readonly numeroPagina = signal(1);
  protected readonly pagina = signal<Pagina<Cliente> | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly totalPaginas = computed(() => {
    const p = this.pagina();
    return p ? Math.max(1, Math.ceil(p.total / p.tamano)) : 1;
  });
  protected readonly rango = computed(() => {
    const p = this.pagina();
    if (!p || p.total === 0) {
      return '';
    }
    const desde = (p.numeroPagina - 1) * p.tamano + 1;
    return `${desde}–${desde + p.items.length - 1} de ${p.total}`;
  });

  // Formulario (nuevo o editar)
  protected readonly abierto = signal(false);
  protected readonly editando = signal<Cliente | null>(null);
  protected readonly guardando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    tipoDocumento: ['6', Validators.required],
    numeroDocumento: [''],
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    direccion: ['', Validators.maxLength(250)],
    correo: ['', [Validators.email, Validators.maxLength(254)]],
    telefono: ['', Validators.pattern(/^\+?[0-9 ()-]{6,20}$/)],
  });

  private readonly consulta$ = new Subject<{ espera: number }>();

  constructor() {
    this.consulta$
      .pipe(
        switchMap(({ espera }) =>
          of(null).pipe(
            debounceTime(espera),
            tap(() => this.cargando.set(true)),
            switchMap(() =>
              this.api
                .buscar({
                  buscar: this.buscar(),
                  incluirInactivos: this.incluirInactivos(),
                  pagina: this.numeroPagina(),
                  tamano: TAMANO,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.errorCarga.set(mensajeDeError(error, 'No pudimos cargar los clientes.'));
                    return of(null);
                  }),
                ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((pagina) => {
        this.cargando.set(false);
        if (pagina) {
          this.errorCarga.set(null);
          this.pagina.set(pagina);
        }
      });

    this.recargar();
    // Desde el panel ("Nuevo cliente") se llega con el formulario abierto (estado de navegación, sin URL).
    if ((history.state as { nuevo?: boolean } | null)?.nuevo && this.puedeEditar()) {
      this.abrir(null);
    }
  }

  protected recargar(espera = 0): void {
    this.consulta$.next({ espera });
  }

  protected alBuscar(event: Event): void {
    this.buscar.set((event.target as HTMLInputElement).value);
    this.numeroPagina.set(1);
    this.recargar(250);
  }

  protected alternarInactivos(event: Event): void {
    this.incluirInactivos.set((event.target as HTMLInputElement).checked);
    this.numeroPagina.set(1);
    this.recargar();
  }

  protected irA(pagina: number): void {
    this.numeroPagina.set(Math.min(Math.max(1, pagina), this.totalPaginas()));
    this.recargar();
  }

  protected abrir(cliente: Cliente | null): void {
    this.editando.set(cliente);
    this.form.reset({
      tipoDocumento: cliente?.tipoDocumento ?? '6',
      numeroDocumento: cliente?.numeroDocumento ?? '',
      nombre: cliente?.nombre ?? '',
      direccion: cliente?.direccion ?? '',
      correo: cliente?.correo ?? '',
      telefono: cliente?.telefono ?? '',
    });
    this.enviado.set(false);
    this.errorGeneral.set(null);
    this.abierto.set(true);
  }

  protected esRuc(): boolean {
    return this.form.controls.tipoDocumento.value === '6';
  }

  protected errorNumero(): string | null {
    const control = this.form.controls.numeroDocumento;
    if (!(control.touched || this.enviado())) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    return errorDocumento(this.form.controls.tipoDocumento.value, control.value);
  }

  protected error(campo: 'nombre' | 'direccion' | 'correo' | 'telefono'): string | null {
    return errorCampo(this.form.controls[campo], this.enviado(), {
      required: this.esRuc() ? 'Escribe la razón social.' : 'Escribe el nombre completo.',
      maxlength: 'Es demasiado largo.',
      email: 'Escribe un correo válido. Ejemplo: compras@cliente.pe',
      pattern: 'Escribe solo números (puede empezar con +).',
    });
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    this.errorGeneral.set(null);
    const v = this.form.getRawValue();
    if (
      this.form.invalid ||
      errorDocumento(v.tipoDocumento, v.numeroDocumento) ||
      this.guardando()
    ) {
      return;
    }
    const datos = {
      tipoDocumento: v.tipoDocumento,
      numeroDocumento: v.numeroDocumento.replace(/\s/g, '').toUpperCase(),
      nombre: v.nombre.trim(),
      direccion: textoONull(v.direccion),
      correo: textoONull(v.correo),
      telefono: textoONull(v.telefono),
    };
    const actual = this.editando();
    const confirmado = await this.confirm.preguntar({
      titulo: actual ? '¿Guardar los cambios del cliente?' : '¿Registrar el cliente?',
      mensaje: actual
        ? `Se actualizarán los datos de ${datos.nombre}.`
        : `Se registrará a ${datos.nombre} (${datos.numeroDocumento}) en tus clientes.`,
      aceptar: actual ? 'Sí, guardar' : 'Sí, registrar',
    });
    if (!confirmado) {
      return;
    }
    this.guardando.set(true);
    (actual ? this.api.actualizar(actual.idPublico, datos) : this.api.crear(datos)).subscribe({
      next: (cliente) => {
        this.guardando.set(false);
        this.abierto.set(false);
        this.toast.mostrar(
          actual ? `Cambios guardados: ${cliente.nombre}` : `Cliente registrado: ${cliente.nombre}`,
          'ok',
        );
        this.recargar();
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        if (!aplicarErroresApi(this.form, error)) {
          this.errorGeneral.set(mensajeDeError(error));
        }
      },
    });
  }

  protected cambiarEstado(cliente: Cliente): void {
    this.api.cambiarEstado(cliente.idPublico, !cliente.activo).subscribe({
      next: (actualizado) => {
        this.toast.mostrar(
          actualizado.activo
            ? `Cliente activado: ${actualizado.nombre}`
            : `Cliente desactivado (ya no aparecerá al emitir): ${actualizado.nombre}`,
          'ok',
        );
        this.recargar();
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }
}
