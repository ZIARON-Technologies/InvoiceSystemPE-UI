import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService, RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import {
  CODIGOS_ERROR,
  codigoDeError,
  erroresPorCampo,
  mensajeDeError,
} from '../../../../core/utils/errores-api';
import { REGLAS_CLAVE, claveValida } from '../../../../core/utils/reglas-clave';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

type Campo =
  | 'nombres'
  | 'apellidoPaterno'
  | 'apellidoMaterno'
  | 'correo'
  | 'clave'
  | 'confirmacion'
  | 'acepta';

/** La contraseña cumple las reglas de la API (8 caracteres, una letra y un número). */
function reglasClave(control: AbstractControl<string>): ValidationErrors | null {
  return claveValida(control.value ?? '') ? null : { reglas: true };
}

/**
 * Crear cuenta (/auth/register), primer paso del inicio. La API envía un código de 6 dígitos al correo: si debe
 * confirmarse antes de entrar (403 `correo-sin-confirmar`), se pasa a confirmarlo con las credenciales solo en memoria
 * (`AuthService.recordarParaConfirmar`) y, al confirmarlo, se entra y sigue el asistente de inicio (`authGuard` lleva a
 * registrar la empresa). Si se puede entrar de una vez, se entra. Ante otro error, se muestra la cuenta creada.
 */
@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './register.component.html',
  host: { class: 'auth-card auth-card-ancha' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  protected readonly rutas = RUTAS_AUTH;
  protected readonly reglas = REGLAS_CLAVE;
  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly enviado = signal(false);
  /** La cuenta se creó pero no se pudo entrar todavía: se muestra la confirmación con el enlace al login. */
  protected readonly cuentaCreada = signal(false);
  /** Mensaje de confirmación proporcionado por la API. */
  protected readonly mensajeRegistro = signal('');
  /** Correo de la cuenta recién creada, solo para mostrar la confirmación. */
  protected readonly correoCuentaCreada = signal('');
  protected readonly error = signal<string | null>(null);
  /** Errores por campo que devolvió la API (400). */
  protected readonly erroresApi = signal<Record<string, string>>({});
  /** El correo ya tiene una cuenta (409): se ofrece iniciar sesión o recuperar la contraseña. */
  protected readonly correoRegistrado = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.maxLength(80)]],
    apellidoPaterno: ['', [Validators.required, Validators.maxLength(80)]],
    apellidoMaterno: ['', [Validators.required, Validators.maxLength(80)]],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    clave: ['', [Validators.required, reglasClave]],
    confirmacion: ['', Validators.required],
    acepta: [false, Validators.requiredTrue],
  });

  private readonly clave = toSignal(this.form.controls.clave.valueChanges, { initialValue: '' });
  protected readonly cumplidas = computed(() => this.reglas.map((r) => r.cumple(this.clave())));

  protected mostrarError(campo: Campo): boolean {
    const control = this.form.controls[campo];
    const local = control.invalid && (control.touched || this.enviado());
    return local || !!this.erroresApi()[campo] || (campo === 'confirmacion' && this.noCoincide());
  }

  protected noCoincide(): boolean {
    const { clave, confirmacion } = this.form.controls;
    return (
      confirmacion.value !== '' &&
      clave.value !== confirmacion.value &&
      (confirmacion.touched || this.enviado())
    );
  }

  protected mensaje(campo: Campo): string {
    const api = this.erroresApi()[campo];
    if (api) {
      return api;
    }
    const control = this.form.controls[campo];
    switch (campo) {
      case 'nombres':
        return control.hasError('required') ? 'Escribe tus nombres.' : 'Máximo 80 caracteres.';
      case 'apellidoPaterno':
        return control.hasError('required') ? 'Escribe tu apellido.' : 'Máximo 80 caracteres.';
      case 'apellidoMaterno':
        return control.hasError('required') ? 'Escribe tu apellido.' : 'Máximo 80 caracteres.';
      case 'correo':
        return control.hasError('required')
          ? 'Escribe tu correo.'
          : 'Revisa el correo. Ejemplo: nombre@empresa.pe';
      case 'clave':
        return control.hasError('required') ? 'Crea una contraseña.' : 'Aún no cumple las reglas.';
      case 'confirmacion':
        return control.hasError('required')
          ? 'Repite la contraseña.'
          : 'Las contraseñas no coinciden.';
      case 'acepta':
        return 'Acepta los términos para continuar.';
    }
  }

  /** Al corregir un campo, se quita el error que había devuelto la API. */
  protected limpiarErrorApi(campo: Campo): void {
    if (this.erroresApi()[campo]) {
      this.erroresApi.update((errores) => {
        const resto = { ...errores };
        delete resto[campo];
        return resto;
      });
    }
    if (campo === 'correo') {
      this.correoRegistrado.set(false);
    }
  }

  protected registrar(): void {
    this.enviado.set(true);
    this.error.set(null);
    this.correoRegistrado.set(false);
    if (this.form.invalid || this.noCoincide() || this.enviando()) {
      return;
    }
    const { nombres, apellidoPaterno, apellidoMaterno, correo, clave } = this.form.getRawValue();
    this.enviando.set(true);
    this.auth
      .registrar({
        nombres: nombres.trim(),
        apellidoPaterno: apellidoPaterno.trim(),
        apellidoMaterno: apellidoMaterno.trim(),
        correo: correo.trim(),
        clave,
      })
      .subscribe({
        next: (respuesta) => {
          const mostrarConfirmacion = () => {
            this.enviando.set(false);
            this.mensajeRegistro.set(respuesta?.message || 'Tu cuenta se creó correctamente.');
            this.correoCuentaCreada.set(correo.trim());
            this.cuentaCreada.set(true);
          };
          const credenciales = { correo: correo.trim(), clave };
          this.auth.iniciarSesion(credenciales).subscribe({
            next: (resultado) =>
              void this.router.navigateByUrl(
                resultado === 'segundoFactor'
                  ? RUTAS_AUTH.segundoFactor
                  : this.auth.destinoTrasEntrar(),
              ),
            error: (error: unknown) => {
              if (codigoDeError(error) !== CODIGOS_ERROR.correoSinConfirmar) {
                mostrarConfirmacion();
                return;
              }
              // La API ya envió el código al correo: se confirma y se entra sin volver a escribir la contraseña.
              this.auth.recordarParaConfirmar(credenciales, true);
              void this.router.navigateByUrl(RUTAS_AUTH.confirmarCorreo, {
                state: { correo: credenciales.correo, codigoEnviado: true },
              });
            },
          });
        },
        error: (error: unknown) => {
          this.enviando.set(false);
          const porCampo = erroresPorCampo(error);
          if (Object.keys(porCampo).length > 0) {
            this.erroresApi.set(porCampo);
            return;
          }
          if ((error as { status?: number }).status === 409) {
            this.correoRegistrado.set(true);
            return;
          }
          this.error.set(mensajeDeError(error));
        },
      });
  }
}
