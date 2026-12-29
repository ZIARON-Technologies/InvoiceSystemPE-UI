import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { tokenDelFragmento } from '../../../../core/utils/enlaces';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { REGLAS_CLAVE, claveValida } from '../../../../core/utils/reglas-clave';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

function reglasClave(control: AbstractControl<string>): ValidationErrors | null {
  return claveValida(control.value ?? '') ? null : { reglas: true };
}

/**
 * Restablece una contraseña con el enlace del correo (token en el fragmento, que no viaja como URL). Al abrirlo, la API
 * gasta el enlace y entrega un token solo para este formulario y por unos minutos: si se recarga la página o se abre
 * el enlace otra vez, hay que pedir uno nuevo.
 */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">Crea una contraseña nueva</h1>
      <p class="auth-subtitle">Elige una contraseña segura para volver a ingresar.</p>
    </div>

    @if (abriendo()) {
      <div class="ui-alert is-info" role="status">
        <app-icon name="loader-circle" [size]="18" class="ui-spin" />
        <span>Revisando el enlace…</span>
      </div>
    } @else if (tokenInvalido()) {
      <div class="ui-alert is-err" role="alert">
        <app-icon name="circle-alert" [size]="18" />
        <span
          >Este enlace venció o ya se abrió antes: cada enlace sirve una sola vez. Pide uno nuevo
          para recuperar tu contraseña.</span
        >
      </div>
      <a [routerLink]="rutas.recuperar" class="ui-btn ui-btn-primary w-full">Pedir otro enlace</a>
    } @else if (completado()) {
      <div class="ui-alert is-ok" role="status">
        <app-icon name="circle-check" [size]="18" />
        <span><strong>Contraseña actualizada.</strong> Ya puedes iniciar sesión.</span>
      </div>
      <a [routerLink]="rutas.login" class="ui-btn ui-btn-primary w-full"
        >Iniciar sesión <app-icon name="arrow-right" [size]="18"
      /></a>
    } @else {
      <form class="flex flex-col gap-4" novalidate [formGroup]="form" (ngSubmit)="guardar()">
        <p class="text-sm text-muted">
          Tienes {{ minutosFormulario() }} minutos para guardarla. Si cierras o recargas esta
          página, tendrás que pedir otro enlace.
        </p>
        <div class="ui-field">
          <label class="ui-label" for="claveNueva">Contraseña nueva</label>
          <div class="ui-input-wrap">
            <app-icon name="lock" [size]="18" />
            <input
              id="claveNueva"
              class="ui-input pr-11"
              formControlName="claveNueva"
              autocomplete="new-password"
              [type]="verClave() ? 'text' : 'password'"
              [class.is-invalid]="errorClaveNueva()"
            />
            <button
              type="button"
              class="ui-input-action"
              [attr.aria-label]="verClave() ? 'Ocultar la contraseña' : 'Ver la contraseña'"
              (click)="verClave.set(!verClave())"
            >
              <app-icon [name]="verClave() ? 'eye-off' : 'eye'" [size]="18" />
            </button>
          </div>
          <ul class="ui-reglas">
            @for (regla of reglas; track regla.texto; let i = $index) {
              <li [class.is-ok]="cumplidas()[i]">
                <app-icon [name]="cumplidas()[i] ? 'circle-check' : 'circle'" [size]="15" />{{
                  regla.texto
                }}
              </li>
            }
          </ul>
          @if (errorClaveNueva()) {
            <p class="ui-field-error">{{ errorClaveNueva() }}</p>
          }
        </div>
        <div class="ui-field">
          <label class="ui-label" for="confirmacion">Repite la contraseña nueva</label>
          <div class="ui-input-wrap">
            <app-icon name="lock" [size]="18" /><input
              id="confirmacion"
              class="ui-input"
              formControlName="confirmacion"
              autocomplete="new-password"
              [type]="verClave() ? 'text' : 'password'"
              [class.is-invalid]="errorConfirmacion()"
            />
          </div>
          @if (errorConfirmacion()) {
            <p class="ui-field-error">{{ errorConfirmacion() }}</p>
          }
        </div>
        @if (errorApi(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="18" /><span>{{ mensaje }}</span>
          </div>
        }
        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="guardando()"
        >
          @if (guardando()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />Guardando…
          } @else {
            Guardar contraseña <app-icon name="arrow-right" [size]="18" />
          }
        </button>
      </form>
    }
    @if (!completado()) {
      <a [routerLink]="rutas.login" class="ui-link self-start">Volver a iniciar sesión</a>
    }
  `,
  host: { class: 'auth-card flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(AuthApi);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);

  protected readonly rutas = RUTAS_AUTH;
  protected readonly reglas = REGLAS_CLAVE;
  protected readonly verClave = signal(false);
  protected readonly enviado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly completado = signal(false);
  protected readonly tokenInvalido = signal(false);
  protected readonly abriendo = signal(true);
  /** Minutos que da la API para el formulario (Correo:MinutosFormularioRecuperacion). */
  protected readonly minutosFormulario = signal(15);
  protected readonly errorApi = signal<string | null>(null);
  private readonly token = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    claveNueva: ['', [Validators.required, reglasClave]],
    confirmacion: ['', Validators.required],
  });
  private readonly claveNueva = toSignal(this.form.controls.claveNueva.valueChanges, {
    initialValue: '',
  });
  protected readonly cumplidas = computed(() =>
    this.reglas.map((regla) => regla.cumple(this.claveNueva())),
  );

  constructor() {
    this.route.fragment.pipe(take(1)).subscribe((fragmento) => {
      const enlace = tokenDelFragmento(fragmento);
      // El token sale de la barra de direcciones y del historial: recargar no lo reutiliza.
      void this.router.navigate([], { replaceUrl: true, fragment: undefined });
      if (!enlace) {
        this.abriendo.set(false);
        this.tokenInvalido.set(true);
        return;
      }
      this.api.abrirEnlaceRecuperacion(enlace).subscribe({
        next: ({ token, expira }) => {
          this.token.set(token);
          this.minutosFormulario.set(
            Math.max(1, Math.round((new Date(expira).getTime() - Date.now()) / 60000)),
          );
          this.abriendo.set(false);
        },
        error: () => {
          this.abriendo.set(false);
          this.tokenInvalido.set(true);
        },
      });
    });
  }

  protected errorClaveNueva(): string | null {
    const control = this.form.controls.claveNueva;
    return control.invalid && (control.touched || this.enviado())
      ? control.hasError('required')
        ? 'Escribe una contraseña nueva.'
        : 'La contraseña aún no cumple las reglas.'
      : null;
  }

  protected errorConfirmacion(): string | null {
    const { claveNueva, confirmacion } = this.form.controls;
    if (!confirmacion.touched && !this.enviado()) return null;
    if (confirmacion.hasError('required')) return 'Repite la contraseña nueva.';
    return confirmacion.value !== claveNueva.value ? 'Las contraseñas no coinciden.' : null;
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    this.errorApi.set(null);
    const { claveNueva, confirmacion } = this.form.getRawValue();
    if (this.form.invalid || claveNueva !== confirmacion || this.guardando() || !this.token())
      return;
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Guardar la contraseña nueva?',
      mensaje: 'La contraseña anterior dejará de funcionar y cerrarás las sesiones abiertas.',
      aceptar: 'Sí, guardar contraseña',
    });
    if (!confirmado) return;

    this.guardando.set(true);
    this.api.restablecerClave(this.token()!, claveNueva).subscribe({
      next: () => {
        this.guardando.set(false);
        this.completado.set(true);
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        const errores = erroresPorCampo(error);
        this.errorApi.set(errores['token'] ?? errores['claveNueva'] ?? mensajeDeError(error));
      },
    });
  }
}
