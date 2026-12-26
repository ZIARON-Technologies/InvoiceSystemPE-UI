import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService, MotivoSalida, RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import {
  borrarPreferencia,
  guardarPreferencia,
  leerPreferencia,
} from '../../../../core/services/ui/storage';
import { CODIGOS_ERROR, codigoDeError, mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Correo recordado en este navegador (solo si el usuario marca la casilla). */
const CLAVE_CORREO = 'isp-correo';

/**
 * Inicio de sesión (/auth/login). Errores en lenguaje claro: credenciales, bloqueo por intentos (423),
 * demasiadas peticiones (429) o sin conexión con el servidor. Si la cuenta tiene verificación en dos pasos, la
 * contraseña correcta lleva a /auth/two-factor (todavía sin sesión). Si la cuenta debe confirmar su correo, lleva a
 * confirmarlo con un código (se envía uno nuevo) y, al confirmarlo, entra sin volver a escribir la contraseña.
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './login.component.html',
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Por qué se llegó aquí (cerró sesión o la sesión venció). Se muestra una sola vez. */
  protected readonly motivo = signal<MotivoSalida | null>(this.auth.tomarMotivoSalida());

  protected readonly rutas = RUTAS_AUTH;
  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly correoRecordado = leerPreferencia(CLAVE_CORREO) ?? '';

  protected readonly form = this.fb.nonNullable.group({
    correo: [this.correoRecordado, [Validators.required, Validators.email]],
    clave: ['', Validators.required],
    recordar: [this.correoRecordado !== ''],
  });

  /** Muestra el error de un campo solo después de intentar enviar o de salir del campo. */
  protected invalido(campo: 'correo' | 'clave'): boolean {
    const control = this.form.controls[campo];
    return control.invalid && (control.touched || this.enviado());
  }

  protected ingresar(): void {
    this.enviado.set(true);
    this.error.set(null);
    if (this.form.invalid || this.enviando()) {
      return;
    }
    const { correo, clave, recordar } = this.form.getRawValue();
    this.enviando.set(true);
    this.auth.iniciarSesion({ correo: correo.trim(), clave }).subscribe({
      next: (resultado) => {
        if (recordar) {
          guardarPreferencia(CLAVE_CORREO, correo.trim());
        } else {
          borrarPreferencia(CLAVE_CORREO);
        }
        void this.router.navigateByUrl(
          resultado === 'segundoFactor' ? RUTAS_AUTH.segundoFactor : this.auth.destinoTrasEntrar(),
        );
      },
      error: (error: unknown) => {
        this.enviando.set(false);
        if (codigoDeError(error) === CODIGOS_ERROR.correoSinConfirmar) {
          this.confirmarCorreo({ correo: correo.trim(), clave });
          return;
        }
        this.error.set(mensajeDeError(error));
      },
    });
  }

  /**
   * La contraseña era correcta pero falta confirmar el correo: lleva a confirmarlo con un código nuevo (el correo va
   * en el estado de la navegación, nunca en la URL; la contraseña, solo en memoria en `AuthService`).
   */
  private confirmarCorreo(credenciales: { correo: string; clave: string }): void {
    this.auth.recordarParaConfirmar(credenciales, false);
    void this.router.navigateByUrl(RUTAS_AUTH.confirmarCorreo, {
      state: { correo: credenciales.correo, pedirCodigo: true },
    });
  }
}
