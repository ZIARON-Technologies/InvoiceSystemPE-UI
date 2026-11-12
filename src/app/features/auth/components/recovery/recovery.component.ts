import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthApi } from '../../../../core/services/auth/auth.api';
import { RUTAS_AUTH } from '../../../../core/services/auth/auth.service';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Recuperar contraseña: pide el correo y avisa que se envió el enlace. Por seguridad el mensaje
 * es el mismo exista o no el correo (la API no revela quién tiene cuenta).
 */
@Component({
  selector: 'app-recovery',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div>
      <h1 class="auth-title">Recupera tu contraseña</h1>
      <p class="auth-subtitle">
        Escribe el correo con el que ingresas y te enviaremos un enlace para crear una nueva.
      </p>
    </div>

    @if (enviadoA(); as destino) {
      <div class="ui-alert is-ok" role="status">
        <app-icon name="circle-check" [size]="17" />
        <span>
          <strong>Revisa tu correo.</strong> Si <strong>{{ destino }}</strong> tiene una cuenta, en
          unos minutos recibirá el enlace. Mira también la carpeta de correo no deseado.
        </span>
      </div>
      <div class="ui-alert is-info">
        <app-icon name="info" [size]="17" />
        <span>
          Versión en construcción: el envío de correos todavía no está activo. Si olvidaste tu
          contraseña, pide ayuda al administrador del sistema.
        </span>
      </div>
    } @else {
      <form class="flex flex-col gap-4" novalidate (submit)="enviar($event)">
        <div class="ui-field">
          <label class="ui-label" for="correo">Correo electrónico</label>
          <div class="ui-input-wrap">
            <app-icon name="mail" [size]="18" />
            <input
              id="correo"
              type="email"
              class="ui-input"
              placeholder="nombre@empresa.pe"
              autocomplete="username"
              autocapitalize="off"
              spellcheck="false"
              [formControl]="correo"
              [class.is-invalid]="invalido()"
              [attr.aria-invalid]="invalido()"
              [attr.aria-describedby]="invalido() ? 'correo-error' : null"
            />
          </div>
          @if (invalido()) {
            <p class="ui-field-error" id="correo-error">
              {{
                correo.hasError('required')
                  ? 'Escribe tu correo.'
                  : 'Ese correo no parece válido. Ejemplo: nombre@empresa.pe'
              }}
            </p>
          }
        </div>

        @if (error()) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" />
            <span>No pudimos conectar con el servidor. Revisa tu internet e intenta de nuevo.</span>
          </div>
        }

        <button
          type="submit"
          class="ui-btn ui-btn-primary ui-btn-lg w-full"
          [disabled]="enviando()"
        >
          @if (enviando()) {
            <app-icon name="loader-circle" [size]="18" class="ui-spin" />
            Enviando…
          } @else {
            Enviar enlace
          }
        </button>
      </form>
    }

    <a [routerLink]="rutas.login" class="ui-link inline-flex items-center gap-1.5 self-start">
      <app-icon name="arrow-left" [size]="16" />
      Volver a iniciar sesión
    </a>
  `,
  host: { class: 'auth-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecoveryComponent {
  private readonly api = inject(AuthApi);

  protected readonly rutas = RUTAS_AUTH;

  protected readonly correo = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly enviadoA = signal<string | null>(null);
  protected readonly error = signal(false);

  protected invalido(): boolean {
    return this.correo.invalid && (this.correo.touched || this.intentado());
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
    this.api.recuperarClave(destino).subscribe({
      next: () => this.enviadoA.set(destino),
      error: () => {
        this.enviando.set(false);
        this.error.set(true);
      },
    });
  }
}
