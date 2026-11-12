import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { PerfilApi } from '../../../../core/services/api/perfil.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo } from '../../../../core/utils/formularios';
import { REGLAS_CLAVE, claveValida } from '../../../../core/utils/reglas-clave';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

function reglasClave(control: AbstractControl<string>): ValidationErrors | null {
  return claveValida(control.value ?? '') ? null : { reglas: true };
}

/**
 * Cambio obligatorio de la contraseña temporal (/auth/change-password). La persona entró con la clave
 * que le dio un administrador; hasta cambiarla, la API no le deja hacer nada más.
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">Crea tu contraseña</h1>
      <p class="auth-subtitle">
        Hola, {{ auth.usuario()?.nombres }}. Entraste con una contraseña temporal; crea una propia
        para continuar. Solo tú la sabrás.
      </p>
    </div>

    <form class="flex flex-col gap-4" novalidate [formGroup]="form" (ngSubmit)="guardar()">
      <div class="ui-field">
        <label class="ui-label" for="claveActual">Contraseña temporal</label>
        <div class="ui-input-wrap">
          <app-icon name="key-round" [size]="18" />
          <input
            id="claveActual"
            class="ui-input"
            formControlName="claveActual"
            autocomplete="current-password"
            [type]="verClave() ? 'text' : 'password'"
            [class.is-invalid]="error('claveActual')"
          />
        </div>
        @if (error('claveActual'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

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
            [class.is-invalid]="error('claveNueva')"
            aria-describedby="reglas-clave"
          />
          <button
            type="button"
            class="ui-input-action"
            [attr.aria-label]="verClave() ? 'Ocultar las contraseñas' : 'Ver las contraseñas'"
            [attr.aria-pressed]="verClave()"
            (click)="verClave.set(!verClave())"
          >
            <app-icon [name]="verClave() ? 'eye-off' : 'eye'" [size]="18" />
          </button>
        </div>
        <ul class="ui-reglas" id="reglas-clave">
          @for (regla of reglas; track regla.texto; let i = $index) {
            <li [class.is-ok]="cumplidas()[i]">
              <app-icon [name]="cumplidas()[i] ? 'circle-check' : 'circle'" [size]="15" />{{
                regla.texto
              }}
            </li>
          }
        </ul>
        @if (error('claveNueva'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

      <div class="ui-field">
        <label class="ui-label" for="confirmacion">Repite la contraseña nueva</label>
        <div class="ui-input-wrap">
          <app-icon name="lock" [size]="18" />
          <input
            id="confirmacion"
            class="ui-input"
            formControlName="confirmacion"
            autocomplete="new-password"
            [type]="verClave() ? 'text' : 'password'"
            [class.is-invalid]="error('confirmacion')"
          />
        </div>
        @if (error('confirmacion'); as e) {
          <p class="ui-field-error">{{ e }}</p>
        }
      </div>

      <button type="submit" class="ui-btn ui-btn-primary ui-btn-lg w-full" [disabled]="guardando()">
        @if (guardando()) {
          <app-icon name="loader-circle" [size]="18" class="ui-spin" />Guardando…
        } @else {
          Guardar y continuar <app-icon name="arrow-right" [size]="18" />
        }
      </button>
    </form>

    <button
      type="button"
      class="ui-link self-center border-0 bg-transparent p-0 cursor-pointer"
      (click)="auth.cerrarSesion()"
    >
      Salir sin cambiarla
    </button>
  `,
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(PerfilApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly reglas = REGLAS_CLAVE;
  protected readonly verClave = signal(false);
  protected readonly guardando = signal(false);
  protected readonly enviado = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    claveActual: ['', Validators.required],
    claveNueva: ['', [Validators.required, reglasClave]],
    confirmacion: ['', Validators.required],
  });
  private readonly claveNueva = toSignal(this.form.controls.claveNueva.valueChanges, {
    initialValue: '',
  });
  protected readonly cumplidas = computed(() =>
    this.reglas.map((r) => r.cumple(this.claveNueva())),
  );

  protected error(campo: 'claveActual' | 'claveNueva' | 'confirmacion'): string | null {
    const { claveNueva, confirmacion } = this.form.controls;
    if (
      campo === 'confirmacion' &&
      confirmacion.value !== '' &&
      claveNueva.value !== confirmacion.value &&
      (confirmacion.touched || this.enviado())
    ) {
      return 'Las contraseñas no coinciden.';
    }
    return errorCampo(this.form.controls[campo], this.enviado(), {
      required:
        campo === 'claveActual'
          ? 'Escribe la contraseña temporal.'
          : 'Escribe la contraseña nueva.',
      reglas: 'La contraseña aún no cumple las reglas.',
    });
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    const { claveActual, claveNueva, confirmacion } = this.form.getRawValue();
    if (this.form.invalid || claveNueva !== confirmacion || this.guardando()) {
      return;
    }
    this.guardando.set(true);
    try {
      await firstValueFrom(this.api.cambiarClave({ claveActual, claveNueva }));
      // Sesión nueva, ya sin la marca de contraseña temporal y con los permisos de su empresa.
      await firstValueFrom(this.auth.renovar());
      this.toast.mostrar('Listo. Ya tienes tu propia contraseña.', 'ok');
      void this.router.navigateByUrl(this.auth.tomarDestino());
    } catch (error) {
      this.guardando.set(false);
      if (!aplicarErroresApi(this.form, error)) {
        this.toast.mostrar(mensajeDeError(error), 'err');
      }
    }
  }
}
