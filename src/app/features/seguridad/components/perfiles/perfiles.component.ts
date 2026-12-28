import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { ModuloPermisos, PerfilAcceso } from '../../../../core/models/seguridad.model';
import { SeguridadApi } from '../../../../core/services/api/seguridad.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Perfiles de la cuenta y sus permisos, agrupados por módulo del menú. Cada cuenta nace con
 * Administrador (todo, no se edita), Vendedor, Supervisor, Contador y Solo lectura; se pueden editar o crear otros ("Caja",
 * "Contador"…). Un perfil en uso no se puede eliminar.
 */
@Component({
  selector: 'app-perfiles',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './perfiles.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PerfilesComponent {
  private readonly api = inject(SeguridadApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly perfiles = signal<PerfilAcceso[]>([]);
  protected readonly modulos = signal<ModuloPermisos[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);

  /** Perfil en edición; `null` con el modal abierto = perfil nuevo. */
  protected readonly editando = signal<PerfilAcceso | null>(null);
  protected readonly abierto = signal(false);
  protected readonly guardando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly marcados = signal<ReadonlySet<string>>(new Set());
  protected readonly errorPermisos = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(60)]],
    descripcion: ['', Validators.maxLength(200)],
  });

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(null);
    forkJoin({ perfiles: this.api.perfiles(), modulos: this.api.permisos() }).subscribe({
      next: ({ perfiles, modulos }) => {
        this.perfiles.set(perfiles);
        this.modulos.set(modulos);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.errorCarga.set(mensajeDeError(error, 'No pudimos cargar los perfiles.'));
        this.cargando.set(false);
      },
    });
  }

  /** Nombre del permiso para mostrar ("Ver clientes"). */
  protected nombrePermiso(codigo: string): string {
    for (const modulo of this.modulos()) {
      const permiso = modulo.permisos.find((p) => p.codigo === codigo);
      if (permiso) {
        return permiso.nombre;
      }
    }
    return codigo;
  }

  protected abrir(perfil: PerfilAcceso | null): void {
    this.editando.set(perfil);
    this.form.reset({ nombre: perfil?.nombre ?? '', descripcion: perfil?.descripcion ?? '' });
    this.marcados.set(new Set(perfil?.permisos ?? []));
    this.enviado.set(false);
    this.errorPermisos.set(null);
    this.abierto.set(true);
  }

  protected error(campo: 'nombre' | 'descripcion'): string | null {
    return errorCampo(this.form.controls[campo], this.enviado(), {
      required: 'Escribe el nombre del perfil. Ejemplo: Caja',
      maxlength: campo === 'nombre' ? 'Máximo 60 caracteres.' : 'Máximo 200 caracteres.',
    });
  }

  protected alternar(codigo: string): void {
    this.marcados.update((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(codigo)) {
        nuevo.delete(codigo);
      } else {
        nuevo.add(codigo);
      }
      return nuevo;
    });
    this.errorPermisos.set(null);
  }

  protected estadoModulo(modulo: ModuloPermisos): 'todos' | 'algunos' | 'ninguno' {
    const marcados = modulo.permisos.filter((p) => this.marcados().has(p.codigo)).length;
    return marcados === 0 ? 'ninguno' : marcados === modulo.permisos.length ? 'todos' : 'algunos';
  }

  /** Marca o desmarca todos los permisos del módulo. */
  protected alternarModulo(modulo: ModuloPermisos): void {
    const marcar = this.estadoModulo(modulo) !== 'todos';
    this.marcados.update((actual) => {
      const nuevo = new Set(actual);
      for (const p of modulo.permisos) {
        if (marcar) {
          nuevo.add(p.codigo);
        } else {
          nuevo.delete(p.codigo);
        }
      }
      return nuevo;
    });
    this.errorPermisos.set(null);
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    if (this.marcados().size === 0) {
      this.errorPermisos.set('Marca al menos un permiso.');
    }
    if (this.form.invalid || this.marcados().size === 0 || this.guardando()) {
      return;
    }
    const datos = {
      nombre: this.form.getRawValue().nombre.trim(),
      descripcion: textoONull(this.form.getRawValue().descripcion),
      // En el orden del catálogo, para que se lean igual que en pantalla.
      permisos: this.modulos()
        .flatMap((m) => m.permisos.map((p) => p.codigo))
        .filter((c) => this.marcados().has(c)),
    };
    const actual = this.editando();
    const confirmado = await this.confirm.preguntar({
      titulo: actual ? '¿Guardar los cambios del perfil?' : '¿Crear el perfil?',
      mensaje: actual
        ? `El perfil «${datos.nombre}» quedará con ${datos.permisos.length} permisos. Quienes lo usan verán los cambios en minutos.`
        : `Se creará el perfil «${datos.nombre}» con ${datos.permisos.length} permisos.`,
      aceptar: actual ? 'Sí, guardar' : 'Sí, crear perfil',
    });
    if (!confirmado) {
      return;
    }
    this.guardando.set(true);
    const peticion = actual
      ? this.api.actualizarPerfil(actual.idPublico, datos)
      : this.api.crearPerfil(datos);
    peticion.subscribe({
      next: (perfil) => {
        this.guardando.set(false);
        this.abierto.set(false);
        this.perfiles.update((lista) =>
          actual
            ? lista.map((p) => (p.idPublico === perfil.idPublico ? perfil : p))
            : [...lista, perfil],
        );
        this.toast.mostrar(
          actual
            ? `Perfil guardado: ${perfil.nombre}. Los cambios se aplican al renovarse cada sesión (en minutos).`
            : `Perfil creado: ${perfil.nombre}`,
          'ok',
        );
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        if (aplicarErroresApi(this.form, error)) {
          return;
        }
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  protected async eliminar(perfil: PerfilAcceso): Promise<void> {
    const confirmado = await this.confirm.preguntar({
      titulo: 'Eliminar perfil',
      mensaje: `Se eliminará el perfil ${perfil.nombre}. Esta acción no se puede deshacer.`,
      aceptar: 'Eliminar',
      peligro: true,
    });
    if (!confirmado) {
      return;
    }
    this.api.eliminarPerfil(perfil.idPublico).subscribe({
      next: () => {
        this.perfiles.update((lista) => lista.filter((p) => p.idPublico !== perfil.idPublico));
        this.toast.mostrar(`Perfil eliminado: ${perfil.nombre}`, 'ok');
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }
}
