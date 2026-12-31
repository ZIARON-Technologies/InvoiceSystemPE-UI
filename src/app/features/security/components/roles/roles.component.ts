import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { PermissionModule, AccessRole } from '../../../../core/models/security.model';
import { SecurityApi } from '../../../../core/services/api/security.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Perfiles de la cuenta y sus permisos, agrupados por módulo del menú. Cada cuenta nace con
 * Administrador (todo, no se edita), Vendedor, Supervisor, Contador y Solo lectura; se pueden editar o crear otros ("Caja",
 * "Contador"…). Un perfil en uso no se puede eliminar.
 */
@Component({
  selector: 'app-roles',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './roles.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolesComponent {
  private readonly api = inject(SecurityApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly roles = signal<AccessRole[]>([]);
  protected readonly modules = signal<PermissionModule[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  /** Perfil en edición; `null` con el modal abierto = perfil nuevo. */
  protected readonly editing = signal<AccessRole | null>(null);
  protected readonly isOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);
  protected readonly checked = signal<ReadonlySet<string>>(new Set());
  protected readonly permissionsError = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    description: ['', Validators.maxLength(200)],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({ roles: this.api.roles(), modules: this.api.permissions() }).subscribe({
      next: ({ roles, modules }) => {
        this.roles.set(roles);
        this.modules.set(modules);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error, 'No pudimos cargar los perfiles.'));
        this.loading.set(false);
      },
    });
  }

  /** Nombre del permiso para mostrar ("Ver clientes"). */
  protected permissionName(code: string): string {
    for (const module of this.modules()) {
      const permission = module.permissions.find((p) => p.code === code);
      if (permission) {
        return permission.name;
      }
    }
    return code;
  }

  protected open(role: AccessRole | null): void {
    this.editing.set(role);
    this.form.reset({ name: role?.name ?? '', description: role?.description ?? '' });
    this.checked.set(new Set(role?.permissions ?? []));
    this.sent.set(false);
    this.permissionsError.set(null);
    this.isOpen.set(true);
  }

  protected error(field: 'name' | 'description'): string | null {
    return fieldError(this.form.controls[field], this.sent(), {
      required: 'Escribe el nombre del perfil. Ejemplo: Caja',
      maxlength: field === 'name' ? 'Máximo 60 caracteres.' : 'Máximo 200 caracteres.',
    });
  }

  protected toggle(code: string): void {
    this.checked.update((current) => {
      const newItem = new Set(current);
      if (newItem.has(code)) {
        newItem.delete(code);
      } else {
        newItem.add(code);
      }
      return newItem;
    });
    this.permissionsError.set(null);
  }

  protected moduleStatus(module: PermissionModule): 'todos' | 'algunos' | 'ninguno' {
    const checked = module.permissions.filter((p) => this.checked().has(p.code)).length;
    return checked === 0 ? 'ninguno' : checked === module.permissions.length ? 'todos' : 'algunos';
  }

  /** Marca o desmarca todos los permisos del módulo. */
  protected toggleModule(module: PermissionModule): void {
    const mark = this.moduleStatus(module) !== 'todos';
    this.checked.update((current) => {
      const newItem = new Set(current);
      for (const p of module.permissions) {
        if (mark) {
          newItem.add(p.code);
        } else {
          newItem.delete(p.code);
        }
      }
      return newItem;
    });
    this.permissionsError.set(null);
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    if (this.checked().size === 0) {
      this.permissionsError.set('Marca al menos un permiso.');
    }
    if (this.form.invalid || this.checked().size === 0 || this.saving()) {
      return;
    }
    const data = {
      name: this.form.getRawValue().name.trim(),
      description: nullOText(this.form.getRawValue().description),
      // En el orden del catálogo, para que se lean igual que en pantalla.
      permissions: this.modules()
        .flatMap((m) => m.permissions.map((p) => p.code))
        .filter((c) => this.checked().has(c)),
    };
    const current = this.editing();
    const confirmed = await this.confirm.ask({
      title: current ? '¿Guardar los cambios del perfil?' : '¿Crear el perfil?',
      message: current
        ? `El perfil «${data.name}» quedará con ${data.permissions.length} permisos. Quienes lo usan verán los cambios en minutos.`
        : `Se creará el perfil «${data.name}» con ${data.permissions.length} permisos.`,
      accept: current ? 'Sí, guardar' : 'Sí, crear perfil',
    });
    if (!confirmed) {
      return;
    }
    this.saving.set(true);
    const request = current
      ? this.api.updateRole(current.publicId, data)
      : this.api.createRole(data);
    request.subscribe({
      next: (role) => {
        this.saving.set(false);
        this.isOpen.set(false);
        this.roles.update((list) =>
          current
            ? list.map((p) => (p.publicId === role.publicId ? role : p))
            : [...list, role],
        );
        this.toast.show(
          current
            ? `Perfil guardado: ${role.name}. Los cambios se aplican al renovarse cada sesión (en minutos).`
            : `Perfil creado: ${role.name}`,
          'ok',
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (applyErrorsApi(this.form, error)) {
          return;
        }
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  protected async remove(role: AccessRole): Promise<void> {
    const confirmed = await this.confirm.ask({
      title: 'Eliminar perfil',
      message: `Se eliminará el perfil ${role.name}. Esta acción no se puede deshacer.`,
      accept: 'Eliminar',
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    this.api.deleteRole(role.publicId).subscribe({
      next: () => {
        this.roles.update((list) => list.filter((p) => p.publicId !== role.publicId));
        this.toast.show(`Perfil eliminado: ${role.name}`, 'ok');
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }
}
