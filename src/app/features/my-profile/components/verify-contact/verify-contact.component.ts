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

import { VerificationChannel, CHANNEL_NAME } from '../../../../core/models/account-security.model';
import { AccountSecurityApi } from '../../../../core/services/api/account-security.api';
import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorsByField, errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Código de 6 dígitos (se aceptan espacios). */
const CODE = /^\s*\d{3}\s*\d{3}\s*$/;

/**
 * Verificar un medio de contacto con un código de 6 dígitos, dentro del centro de seguridad:
 * - `correo`: alternativa al enlace; el código llega al correo de la cuenta.
 * - `celular`: respaldo del segundo paso; se elige cómo recibir el código (mensaje de texto, llamada o WhatsApp,
 *   según lo que ofrezca el proveedor).
 * Primero se envía el código y luego se escribe. No se confirma con una ventana aparte: es una verificación,
 * como escribir el código al iniciar sesión.
 */
@Component({
  selector: 'app-verify-contact',
  imports: [TxPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      (isOpenChange)="isOpen.set($event)"
      [title]="type() === 'email' ? ('common.confirmEmail' | tx) : ('my-profile.verifyPhone' | tx)"
      width="sm"
    >
      <form id="form-contact" class="flex flex-col gap-4" novalidate (submit)="send($event)">
        @if (!aSent()) {
          @if (type() === 'email') {
            <p class="m-0 text-muted">
              {{ 'my-profile.weWillSend6Digit' | tx }} <strong>{{ email() }}</strong>.
            </p>
          } @else {
            <p class="m-0 text-muted">
              {{ 'my-profile.weWillSendCodePhone' | tx }} <strong>{{ phone() }}</strong>{{ 'my-profile.howWouldLikeReceive' | tx }}
            </p>
            <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="'my-profile.howReceiveCode' | tx">
              @for (c of channels(); track c) {
                <label class="ui-check">
                  <input
                    type="radio"
                    name="canal"
                    [checked]="channel() === c"
                    (change)="channel.set(c)"
                  />
                  {{ channelName[c] }}
                </label>
              }
            </div>
          }
        } @else {
          <div class="ui-alert is-ok" role="status">
            <app-icon [name]="type() === 'email' ? 'mail' : 'phone'" [size]="17" />
            <span
              >{{ 'my-profile.weSentCode' | tx }} <strong>{{ aSent() }}</strong>.
              @if (type() === 'email') {
                {{ 'my-profile.alsoCheckSpamFolder' | tx }}
              }
            </span>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="contact-code">{{ 'common.n6DigitCode' | tx }}</label>
            <div class="ui-input-wrap">
              <app-icon name="key-round" [size]="18" />
              <input
                id="contact-code"
                class="ui-input font-mono tracking-[0.3em]"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                placeholder="000000"
                [formControl]="code"
                [class.is-invalid]="codeError()"
              />
            </div>
            @if (codeError(); as e) {
              <p class="ui-field-error">{{ e }}</p>
            }
          </div>
          <button
            type="button"
            class="ui-link self-start"
            [disabled]="processing()"
            (click)="request()"
          >
            {{ 'common.sendAnotherCode' | tx }}
          </button>
        }
        @if (error(); as message) {
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
          </div>
        }
      </form>
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn-ghost" (click)="isOpen.set(false)">
          {{ 'common.cancel' | tx }}
        </button>
        <button
          type="submit"
          form="form-contact"
          class="ui-btn ui-btn-primary"
          [disabled]="processing()"
        >
          @if (processing()) {
            <app-icon name="loader-circle" [size]="16" class="ui-spin" />
          }
          {{ aSent() ? 'Verificar' : ('common.sendCode' | tx) }}
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyContactComponent {
  private readonly api = inject(AccountSecurityApi);
  private readonly authApi = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly isOpen = model(false);
  readonly type = input.required<'email' | 'phone'>();
  /** Celular enmascarado ("••• ••• 321"). */
  readonly phone = input<string | null>(null);
  /** Medios disponibles para el celular. */
  readonly channels = input<VerificationChannel[]>([]);
  /** Se emite al verificar, para recargar el estado. */
  readonly verified = output<void>();

  protected readonly channelName = CHANNEL_NAME;
  protected readonly email = computed(() => this.auth.user()?.email ?? '');
  protected readonly channel = signal<VerificationChannel>('Sms');
  protected readonly aSent = signal<string | null>(null);
  protected readonly processing = signal(false);
  protected readonly attempted = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly errorApi = signal<string | null>(null);
  protected readonly code = new FormControl('', { nonNullable: true });

  /** Restablece el formulario cada vez que se abre la ventana de verificación. */
  constructor() {
    // Cada vez que se abre: desde el principio, con el primer medio disponible elegido.
    effect(() => {
      if (this.isOpen()) {
        this.aSent.set(null);
        this.error.set(null);
        this.errorApi.set(null);
        this.attempted.set(false);
        this.code.reset();
        this.channel.set(this.channels()[0] ?? 'Sms');
      }
    });
  }

  /** Valida y devuelve el mensaje del código de seis dígitos. */
  protected codeError(): string | null {
    if (this.errorApi()) {
      return this.errorApi();
    }
    if (!this.attempted()) {
      return null;
    }
    const value = this.code.value;
    if (value.trim() === '') {
      return tx('common.enter6DigitCodeReceived');
    }
    return CODE.test(value) ? null : tx('common.codeHas6Digits');
  }

  /** Envía el código o lo verifica según el paso activo de la ventana. */
  protected send(event: Event): void {
    event.preventDefault();
    if (this.aSent()) {
      this.verify();
    } else {
      this.request();
    }
  }

  /** Solicita un código de correo o celular y enfoca el campo al recibirlo. */
  protected request(): void {
    if (this.processing()) {
      return;
    }
    this.processing.set(true);
    this.error.set(null);
    this.errorApi.set(null);
    const onSend = (destination: string): void => {
      this.processing.set(false);
      this.aSent.set(destination);
      this.attempted.set(false);
      this.code.reset();
      queueMicrotask(() => document.getElementById('contact-code')?.focus());
    };
    const onFail = (error: unknown): void => {
      this.processing.set(false);
      this.error.set(errorMessage(error));
    };
    if (this.type() === 'email') {
      const email = this.email();
      this.authApi
        .requestConfirmationCode(email)
        .subscribe({ next: () => onSend(email), error: onFail });
    } else {
      this.api.sendPhoneCode(this.channel()).subscribe({ next: onSend, error: onFail });
    }
  }

  /** Verifica el código escrito y notifica al contenedor si fue aceptado. */
  private verify(): void {
    this.attempted.set(true);
    this.errorApi.set(null);
    this.error.set(null);
    if (this.processing() || this.codeError()) {
      return;
    }
    const code = this.code.value.replace(/\s+/g, '');
    this.processing.set(true);
    const verification =
      this.type() === 'email'
        ? this.authApi.confirmEmailWithCode(this.email(), code)
        : this.api.verifyPhone(code);
    verification.subscribe({
      next: () => {
        this.processing.set(false);
        this.isOpen.set(false);
        this.toast.show(
          this.type() === 'email' ? tx('my-profile.confirmedEmail') : tx('my-profile.verifiedPhone'),
          'ok',
        );
        this.verified.emit();
      },
      error: (error: unknown) => {
        this.processing.set(false);
        const errors = errorsByField(error);
        if (errors['code']) {
          this.errorApi.set(errors['code']);
          this.code.reset();
        } else {
          this.error.set(errorMessage(error));
        }
      },
    });
  }
}
