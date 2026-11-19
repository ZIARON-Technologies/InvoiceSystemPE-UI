import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { CanalVerificacion, NOMBRE_CANAL } from '../../../../core/models/seguridad-cuenta.model';
import { SeguridadCuentaApi } from '../../../../core/services/api/seguridad-cuenta.api';
import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Código de 6 dígitos (se aceptan espacios). */
const CODIGO = /^\s*\d{3}\s*\d{3}\s*$/;

/**
 * Verificar un medio de contacto con un código de 6 dígitos, dentro del centro de seguridad:
 * - `correo`: alternativa al enlace; el código llega al correo de la cuenta.
 * - `celular`: respaldo del segundo paso; se elige cómo recibir el código (mensaje de texto, llamada o WhatsApp,
 *   según lo que ofrezca el proveedor).
 * Primero se envía el código y luego se escribe. No se confirma con una ventana aparte: es una verificación,
 * como escribir el código al iniciar sesión.
 */
@Component({
  selector: 'app-verificar-contacto',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [abierto]="abierto()"
      (abiertoChange)="abierto.set($event)"
      [titulo]="tipo() === 'correo' ? 'Confirma tu correo' : 'Verifica tu celular'"
      ancho="sm"
    >
      <form id="form-contacto" class="flex flex-col gap-4" novalidate (submit)="enviar($event)">
        @if (!enviadoA()) {
          @if (tipo() === 'correo') {
            <p class="m-0 text-muted">
              Te enviaremos un código de 6 dígitos a <strong>{{ correo() }}</strong>.
            </p>
          } @else {
            <p class="m-0 text-muted">
              Te enviaremos un código a tu celular <strong>{{ telefono() }}</strong>. ¿Cómo
              prefieres recibirlo?
            </p>
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Cómo recibir el código">
              @for (c of canales(); track c) {
                <label class="ui-check">
                  <input
                    type="radio"
                    name="canal"
                    [checked]="canal() === c"
                    (change)="canal.set(c)"
                  />
                  {{ nombreCanal[c] }}
                </label>
              }
            </div>
          }
        } @else {
          <div class="ui-alert is-ok" role="status">
            <app-icon [name]="tipo() === 'correo' ? 'mail' : 'phone'" [size]="17" />
            <span
              >Enviamos el código a <strong>{{ enviadoA() }}</strong>.
              @if (tipo() === 'correo') {
                Revisa también la carpeta de correo no deseado.
              }
            </span>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="contacto-codigo">Código de 6 dígitos</label>
            <div class="ui-input-wrap">
              <app-icon name="key-round" [size]="18" />
              <input
                id="contacto-codigo"
                class="ui-input font-mono tracking-[0.3em]"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                placeholder="000000"
                [formControl]="codigo"
                [class.is-invalid]="errorCodigo()"
              />
            </div>
            @if (errorCodigo(); as e) {
              <p class="ui-field-error">{{ e }}</p>
            }
          </div>
          <button
            type="button"
            class="ui-link self-start"
            [disabled]="procesando()"
            (click)="pedir()"
          >
            Enviar otro código
          </button>
        }
        @if (error(); as mensaje) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
          </div>
        }
      </form>
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn-ghost" (click)="abierto.set(false)">
          Cancelar
        </button>
        <button
          type="submit"
          form="form-contacto"
          class="ui-btn ui-btn-primary"
          [disabled]="procesando()"
        >
          @if (procesando()) {
            <app-icon name="loader-circle" [size]="16" class="ui-spin" />
          }
          {{ enviadoA() ? 'Verificar' : 'Enviar código' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificarContactoComponent {
  private readonly api = inject(SeguridadCuentaApi);
  private readonly authApi = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly abierto = model(false);
  readonly tipo = input.required<'correo' | 'celular'>();
  /** Celular enmascarado ("••• ••• 321"). */
  readonly telefono = input<string | null>(null);
  /** Medios disponibles para el celular. */
  readonly canales = input<CanalVerificacion[]>([]);
  /** Se emite al verificar, para recargar el estado. */
  readonly verificado = output<void>();

  protected readonly nombreCanal = NOMBRE_CANAL;
  protected readonly correo = computed(() => this.auth.usuario()?.correo ?? '');
  protected readonly canal = signal<CanalVerificacion>('Sms');
  protected readonly enviadoA = signal<string | null>(null);
  protected readonly procesando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly errorApi = signal<string | null>(null);
  protected readonly codigo = new FormControl('', { nonNullable: true });

  /** Restablece el formulario cada vez que se abre la ventana de verificación. */
  constructor() {
    // Cada vez que se abre: desde el principio, con el primer medio disponible elegido.
    effect(() => {
      if (this.abierto()) {
        this.enviadoA.set(null);
        this.error.set(null);
        this.errorApi.set(null);
        this.intentado.set(false);
        this.codigo.reset();
        this.canal.set(this.canales()[0] ?? 'Sms');
      }
    });
  }

  /** Valida y devuelve el mensaje del código de seis dígitos. */
  protected errorCodigo(): string | null {
    if (this.errorApi()) {
      return this.errorApi();
    }
    if (!this.intentado()) {
      return null;
    }
    const valor = this.codigo.value;
    if (valor.trim() === '') {
      return 'Escribe el código de 6 dígitos que te llegó.';
    }
    return CODIGO.test(valor) ? null : 'El código tiene 6 dígitos.';
  }

  /** Envía el código o lo verifica según el paso activo de la ventana. */
  protected enviar(event: Event): void {
    event.preventDefault();
    if (this.enviadoA()) {
      this.verificar();
    } else {
      this.pedir();
    }
  }

  /** Solicita un código de correo o celular y enfoca el campo al recibirlo. */
  protected pedir(): void {
    if (this.procesando()) {
      return;
    }
    this.procesando.set(true);
    this.error.set(null);
    this.errorApi.set(null);
    const alEnviar = (destino: string): void => {
      this.procesando.set(false);
      this.enviadoA.set(destino);
      this.intentado.set(false);
      this.codigo.reset();
      queueMicrotask(() => document.getElementById('contacto-codigo')?.focus());
    };
    const alFallar = (error: unknown): void => {
      this.procesando.set(false);
      this.error.set(mensajeDeError(error));
    };
    if (this.tipo() === 'correo') {
      const correo = this.correo();
      this.authApi
        .pedirCodigoConfirmacion(correo)
        .subscribe({ next: () => alEnviar(correo), error: alFallar });
    } else {
      this.api.enviarCodigoTelefono(this.canal()).subscribe({ next: alEnviar, error: alFallar });
    }
  }

  /** Verifica el código escrito y notifica al contenedor si fue aceptado. */
  private verificar(): void {
    this.intentado.set(true);
    this.errorApi.set(null);
    this.error.set(null);
    if (this.procesando() || this.errorCodigo()) {
      return;
    }
    const codigo = this.codigo.value.replace(/\s+/g, '');
    this.procesando.set(true);
    const verificacion =
      this.tipo() === 'correo'
        ? this.authApi.confirmarCorreoConCodigo(this.correo(), codigo)
        : this.api.verificarTelefono(codigo);
    verificacion.subscribe({
      next: () => {
        this.procesando.set(false);
        this.abierto.set(false);
        this.toast.mostrar(
          this.tipo() === 'correo' ? 'Confirmaste tu correo.' : 'Verificaste tu celular.',
          'ok',
        );
        this.verificado.emit();
      },
      error: (error: unknown) => {
        this.procesando.set(false);
        const errores = erroresPorCampo(error);
        if (errores['codigo']) {
          this.errorApi.set(errores['codigo']);
          this.codigo.reset();
        } else {
          this.error.set(mensajeDeError(error));
        }
      },
    });
  }
}
