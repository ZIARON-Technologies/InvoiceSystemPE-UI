import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';

import { PerfilUsuario } from '../../../../core/models/perfil.model';
import { PerfilApi } from '../../../../core/services/api/perfil.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { REGLAS_CLAVE, claveValida } from '../../../../core/utils/reglas-clave';
import { iniciales, nombreCompleto } from '../../../../core/utils/texto';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ActividadCuentaComponent } from '../actividad-cuenta/actividad-cuenta.component';
import { SeguridadCuentaComponent } from '../seguridad-cuenta/seguridad-cuenta.component';

const TELEFONO = /^\+?[0-9 ()-]{6,20}$/;

function reglasClave(control: AbstractControl<string>): ValidationErrors | null {
  return claveValida(control.value ?? '') ? null : { reglas: true };
}

/**
 * Mi perfil: nombres, apellido paterno y materno, y teléfono, y cambio de contraseña. El correo es el usuario de inicio
 * de sesión y no se cambia aquí. No se piden DNI ni dirección: en los comprobantes van los datos de
 * la empresa y del cliente, no los de quien los emite. Debajo, el centro de seguridad de la cuenta
 * (correo confirmado, verificación en dos pasos, códigos de recuperación y celular).
 */
@Component({
  selector: 'app-mi-perfil',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    IconComponent,
    SeguridadCuentaComponent,
    ActividadCuentaComponent,
  ],
  templateUrl: './mi-perfil.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MiPerfilComponent {
  private readonly api = inject(PerfilApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly perfil = signal<PerfilUsuario | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);

  protected readonly guardando = signal(false);
  protected readonly enviadoDatos = signal(false);
  protected readonly datos = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.maxLength(80)]],
    apellidoPaterno: ['', [Validators.required, Validators.maxLength(80)]],
    apellidoMaterno: ['', [Validators.required, Validators.maxLength(80)]],
    telefono: ['', Validators.pattern(TELEFONO)],
  });

  protected readonly cambiando = signal(false);
  protected readonly enviadoClave = signal(false);
  protected readonly verClave = signal(false);
  protected readonly reglas = REGLAS_CLAVE;
  protected readonly clave = this.fb.nonNullable.group({
    claveActual: ['', Validators.required],
    claveNueva: ['', [Validators.required, reglasClave]],
    confirmacion: ['', Validators.required],
  });
  private readonly claveNueva = toSignal(this.clave.controls.claveNueva.valueChanges, {
    initialValue: '',
  });
  protected readonly cumplidas = computed(() =>
    this.reglas.map((r) => r.cumple(this.claveNueva())),
  );

  protected readonly iniciales = computed(() => {
    const p = this.perfil();
    return p ? iniciales(nombreCompleto(p)) : '';
  });

  constructor() {
    this.api.obtener().subscribe({
      next: (perfil) => {
        this.perfil.set(perfil);
        this.datos.reset({
          nombres: perfil.nombres,
          apellidoPaterno: perfil.apellidoPaterno,
          apellidoMaterno: perfil.apellidoMaterno,
          telefono: perfil.telefono ?? '',
        });
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.errorCarga.set(mensajeDeError(error, 'No pudimos cargar tus datos.'));
        this.cargando.set(false);
      },
    });
  }

  protected error(
    campo: 'nombres' | 'apellidoPaterno' | 'apellidoMaterno' | 'telefono',
  ): string | null {
    return errorCampo(this.datos.controls[campo], this.enviadoDatos(), {
      required:
        campo === 'nombres'
          ? 'Escribe tus nombres.'
          : campo === 'apellidoPaterno'
            ? 'Escribe tu apellido paterno.'
            : 'Escribe tu apellido materno.',
      maxlength: 'Máximo 80 caracteres.',
      pattern: 'Escribe solo números (puede empezar con +). Ejemplo: 987 654 321',
    });
  }

  protected errorClave(campo: 'claveActual' | 'claveNueva' | 'confirmacion'): string | null {
    if (campo === 'confirmacion' && this.noCoincide()) {
      return 'Las contraseñas no coinciden.';
    }
    return errorCampo(this.clave.controls[campo], this.enviadoClave(), {
      required:
        campo === 'claveActual'
          ? 'Escribe tu contraseña actual.'
          : campo === 'claveNueva'
            ? 'Escribe la contraseña nueva.'
            : 'Vuelve a escribir la contraseña nueva.',
      reglas: 'La contraseña aún no cumple las reglas.',
    });
  }

  protected noCoincide(): boolean {
    const { claveNueva, confirmacion } = this.clave.controls;
    return (
      confirmacion.value !== '' &&
      claveNueva.value !== confirmacion.value &&
      (confirmacion.touched || this.enviadoClave())
    );
  }

  protected async guardarDatos(): Promise<void> {
    this.enviadoDatos.set(true);
    if (this.datos.invalid || this.guardando()) {
      return;
    }
    const { nombres, apellidoPaterno, apellidoMaterno, telefono } = this.datos.getRawValue();
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Guardar tus datos?',
      mensaje: 'Se actualizarán tu nombre y tu teléfono.',
      aceptar: 'Sí, guardar',
    });
    if (!confirmado) {
      return;
    }
    this.guardando.set(true);
    this.api
      .actualizar({
        nombres: nombres.trim(),
        apellidoPaterno: apellidoPaterno.trim(),
        apellidoMaterno: apellidoMaterno.trim(),
        telefono: textoONull(telefono),
      })
      .subscribe({
        next: (perfil) => {
          this.perfil.set(perfil);
          this.auth.actualizarUsuario({
            nombres: perfil.nombres,
            apellidoPaterno: perfil.apellidoPaterno,
            apellidoMaterno: perfil.apellidoMaterno,
          });
          this.datos.markAsPristine();
          this.guardando.set(false);
          this.toast.mostrar('Guardamos tus datos.', 'ok');
        },
        error: (error: unknown) => {
          this.guardando.set(false);
          if (!aplicarErroresApi(this.datos, error)) {
            this.toast.mostrar(mensajeDeError(error), 'err');
          }
        },
      });
  }

  protected async cambiarClave(): Promise<void> {
    this.enviadoClave.set(true);
    if (this.clave.invalid || this.noCoincide() || this.cambiando()) {
      return;
    }
    const { claveActual, claveNueva } = this.clave.getRawValue();
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Cambiar tu contraseña?',
      mensaje: 'Se cerrará tu sesión en los demás equipos.',
      aceptar: 'Sí, cambiar',
    });
    if (!confirmado) {
      return;
    }
    this.cambiando.set(true);
    this.api.cambiarClave({ claveActual, claveNueva }).subscribe({
      next: () => {
        this.cambiando.set(false);
        this.enviadoClave.set(false);
        this.clave.reset();
        this.auth.ocultarRecordatorioClave();
        this.toast.mostrar(
          'Cambiaste tu contraseña. Cerramos tu sesión en los demás equipos.',
          'ok',
        );
      },
      error: (error: unknown) => {
        this.cambiando.set(false);
        if (!aplicarErroresApi(this.clave, error)) {
          this.toast.mostrar(mensajeDeError(error), 'err');
        }
      },
    });
  }
}
