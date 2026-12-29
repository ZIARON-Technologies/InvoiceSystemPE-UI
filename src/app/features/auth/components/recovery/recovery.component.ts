import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { REGLAS_CLAVE, claveValida } from '../../../../core/utils/reglas-clave';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Cómo recibir la recuperación: un enlace o un código de 6 dígitos para escribir aquí mismo. */
type Medio = 'enlace' | 'codigo';

function reglasClave(control: AbstractControl<string>): ValidationErrors | null {
  return claveValida(control.value ?? '') ? null : { reglas: true };
}

/**
 * Recuperar contraseña (/auth/recovery). Se elige recibir un enlace o un código de 6 dígitos por correo; con el
 * código, la contraseña nueva se crea en esta misma pantalla (útil si el correo se lee en otro equipo). Por
 * seguridad el mensaje es el mismo exista o no el correo (la API no revela quién tiene cuenta).
 */
@Component({
  selector: 'app-recovery',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './recovery.component.html',
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecoveryComponent {
  private readonly api = inject(AuthApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);

  /** Si no hay envío de correos se avisa que el enlace o código no llegará (si la consulta falla, no se avisa). */
  protected readonly correoActivo = toSignal(
    this.api.correoActivo().pipe(catchError(() => of(true))),
    { initialValue: true },
  );

  protected readonly rutas = RUTAS_AUTH;
  protected readonly reglas = REGLAS_CLAVE;

  protected readonly medio = signal<Medio>('enlace');
  protected readonly correo = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly enviadoA = signal<string | null>(null);
  protected readonly error = signal(false);

  /** Paso 2 con código: código + contraseña nueva. */
  protected readonly restablecer = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^\s*\d{3}\s*\d{3}\s*$/)]],
    claveNueva: ['', [Validators.required, reglasClave]],
    confirmacion: ['', Validators.required],
  });
  protected readonly verClave = signal(false);
  protected readonly intentadoClave = signal(false);
  protected readonly guardando = signal(false);
  protected readonly completado = signal(false);
  protected readonly errorApi = signal<string | null>(null);
  private readonly claveNueva = toSignal(this.restablecer.controls.claveNueva.valueChanges, {
    initialValue: '',
  });
  protected readonly cumplidas = computed(() =>
    this.reglas.map((regla) => regla.cumple(this.claveNueva())),
  );

  protected invalido(): boolean {
    return this.correo.invalid && (this.correo.touched || this.intentado());
  }

  protected errorRestablecer(campo: 'codigo' | 'claveNueva' | 'confirmacion'): string | null {
    const control = this.restablecer.controls[campo];
    if (!control.touched && !this.intentadoClave()) {
      return null;
    }
    switch (campo) {
      case 'codigo':
        return control.hasError('required')
          ? 'Escribe el código que te enviamos.'
          : control.invalid
            ? 'El código tiene 6 dígitos.'
            : null;
      case 'claveNueva':
        return control.hasError('required')
          ? 'Escribe una contraseña nueva.'
          : control.invalid
            ? 'La contraseña aún no cumple las reglas.'
            : null;
      default:
        return control.hasError('required')
          ? 'Repite la contraseña nueva.'
          : control.value !== this.restablecer.controls.claveNueva.value
            ? 'Las contraseñas no coinciden.'
            : null;
    }
  }

  protected enviar(event: Event): void {
    event.preventDefault();
    this.intentado.set(true);
    this.error.set(false);
    if (this.correo.invalid || this.enviando()) {
      return;
    }
    const destino = this.correo.value.trim();
    this.enviando.set(true);
    const solicitud =
      this.medio() === 'codigo'
        ? this.api.recuperarClaveConCodigo(destino)
        : this.api.recuperarClave(destino);
    solicitud.subscribe({
      next: () => {
        this.enviando.set(false);
        this.enviadoA.set(destino);
        if (this.medio() === 'codigo') {
          queueMicrotask(() => document.getElementById('codigo')?.focus());
        }
      },
      error: () => {
        this.enviando.set(false);
        this.error.set(true);
      },
    });
  }

  /** Vuelve al primer paso para corregir el correo o pedir otro código. */
  protected otraVez(): void {
    this.enviadoA.set(null);
    this.restablecer.reset();
    this.intentadoClave.set(false);
    this.errorApi.set(null);
  }

  protected async guardar(event: Event): Promise<void> {
    event.preventDefault();
    this.intentadoClave.set(true);
    this.errorApi.set(null);
    const { codigo, claveNueva, confirmacion } = this.restablecer.getRawValue();
    const destino = this.enviadoA();
    if (this.restablecer.invalid || claveNueva !== confirmacion || this.guardando() || !destino) {
      return;
    }
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Guardar la contraseña nueva?',
      mensaje: 'La contraseña anterior dejará de funcionar y se cerrarán las sesiones abiertas.',
      aceptar: 'Sí, guardar contraseña',
    });
    if (!confirmado) {
      return;
    }
    this.guardando.set(true);
    this.api.restablecerClaveConCodigo(destino, codigo.replace(/\s+/g, ''), claveNueva).subscribe({
      next: () => {
        this.guardando.set(false);
        this.completado.set(true);
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        const errores = erroresPorCampo(error);
        this.errorApi.set(errores['codigo'] ?? errores['claveNueva'] ?? mensajeDeError(error));
      },
    });
  }
}
