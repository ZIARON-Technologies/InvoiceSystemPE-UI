import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ApiKey, ApiKeysApi } from '../../../../core/services/api/api-keys.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** API keys de integradores: el secreto se muestra solo una vez al crearlo. */
@Component({
  selector: 'app-api-keys',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './api-keys.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeysComponent {
  private readonly api = inject(ApiKeysApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly keys = signal<ApiKey[]>([]);
  protected readonly abierto = signal(false);
  protected readonly claveCreada = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(80)]],
    ambiente: ['Prueba' as 'Prueba' | 'Produccion'],
    expira: [''],
  });
  constructor() {
    this.recargar();
  }
  protected recargar(): void {
    this.api.listar().subscribe({
      next: (k) => {
        this.keys.set(k);
        this.error.set(null);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
  protected async crear(): Promise<void> {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Crear API key?',
        mensaje: 'La clave completa se mostrará una sola vez. Guárdala en un gestor de secretos.',
        aceptar: 'Sí, crear',
      }))
    )
      return;
    this.api.crear({ ...v, expira: v.expira || null }).subscribe({
      next: (r) => {
        this.abierto.set(false);
        this.claveCreada.set(r.clave);
        this.recargar();
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
  protected async revocar(key: ApiKey): Promise<void> {
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Revocar API key?',
        mensaje: `La integración ${key.nombre} dejará de funcionar de inmediato.`,
        aceptar: 'Sí, revocar',
      }))
    )
      return;
    this.api.revocar(key.idPublico).subscribe({
      next: () => {
        this.toast.mostrar('API key revocada.', 'ok');
        this.recargar();
      },
      error: (e) => this.toast.mostrar(mensajeDeError(e), 'err'),
    });
  }
  protected etiquetaAmbiente(ambiente: ApiKey['ambiente']): string {
    return ambiente === 'Prueba' ? 'Integración' : 'Producción';
  }
}
