import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';

import { APP_NOMBRE } from '../../../../core/config/app.constants';
import {
  CodigosRecuperacion,
  ConfiguracionMfa,
  EstadoSeguridad,
} from '../../../../core/models/seguridad-cuenta.model';
import { SeguridadCuentaApi } from '../../../../core/services/api/seguridad-cuenta.api';
import { AuthApi } from '../../../../core/services/auth/auth.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { descargarTexto } from '../../../../core/utils/archivos';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { VerificarContactoComponent } from '../verificar-contacto/verificar-contacto.component';

/** Código de 6 dígitos de la aplicación (se aceptan espacios). */
const CODIGO_APP = /^\s*\d{3}\s*\d{3}\s*$/;
/** Código de la aplicación o de recuperación (para desactivar). */
const CODIGO_APP_O_RECUPERACION = /^\s*(\d{3}\s*\d{3}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})\s*$/;
/** Con pocos códigos de recuperación se sugiere generar nuevos. */
const POCOS_CODIGOS = 3;

/** Qué muestra la ventana de verificación en dos pasos. */
type Paso = 'qr' | 'regenerar' | 'desactivar' | 'codigos';

/**
 * Centro de seguridad de la cuenta (Mi perfil y configuración guiada). Muestra el correo confirmado (con enlace o
 * código), la verificación en dos pasos, los códigos de recuperación y el celular (respaldo por mensaje de texto o
 * llamada cuando haya proveedor). Todo es
 * opcional: se recomienda, nunca se exige. Activar, generar códigos y desactivar se confirman antes de llamar
 * a la API; los códigos de recuperación se muestran una sola vez (copiar o descargar .txt).
 */
@Component({
  selector: 'app-seguridad-cuenta',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    IconComponent,
    ModalComponent,
    VerificarContactoComponent,
  ],
  templateUrl: './seguridad-cuenta.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeguridadCuentaComponent {
  private readonly api = inject(SeguridadCuentaApi);
  private readonly authApi = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  /** Texto de la cabecera; en la configuración guiada se presenta como paso recomendado. */
  readonly subtitulo = input(
    'Recomendado: protege tu cuenta aunque alguien llegue a conocer tu contraseña. Es opcional.',
  );

  protected readonly nombreApp = APP_NOMBRE;
  protected readonly estado = signal<EstadoSeguridad | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly reenviando = signal(false);

  protected readonly ventana = signal(false);
  protected readonly paso = signal<Paso>('qr');
  protected readonly configuracion = signal<ConfiguracionMfa | null>(null);
  protected readonly codigos = signal<string[]>([]);
  protected readonly guardados = signal(false);
  protected readonly procesando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly errorVentana = signal<string | null>(null);
  protected readonly verClave = signal(false);
  /** Ventana para confirmar el correo o verificar el celular con un código. */
  protected readonly verificando = signal<'correo' | 'celular' | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    codigo: ['', Validators.required],
    claveActual: [''],
  });

  /** Cuántas protecciones recomendadas tiene (correo, dos pasos, códigos suficientes). */
  protected readonly nivel = computed(() => {
    const e = this.estado();
    if (!e) {
      return { puntos: 0, texto: '', clase: '' };
    }
    const puntos =
      Number(e.correoConfirmado) +
      Number(e.mfaHabilitado) +
      Number(e.mfaHabilitado && e.codigosRecuperacionDisponibles > POCOS_CODIGOS);
    return puntos === 3
      ? { puntos, texto: 'Protección alta', clase: 'is-ok' }
      : puntos >= 1 && e.mfaHabilitado
        ? { puntos, texto: 'Protección buena', clase: 'is-info' }
        : { puntos, texto: 'Protección básica', clase: 'is-warn' };
  });
  protected readonly pocosCodigos = computed(() => {
    const e = this.estado();
    return !!e && e.mfaHabilitado && e.codigosRecuperacionDisponibles <= POCOS_CODIGOS;
  });

  protected readonly tituloVentana = computed(() => {
    switch (this.paso()) {
      case 'qr':
        return 'Activa la verificación en dos pasos';
      case 'regenerar':
        return 'Genera códigos de recuperación nuevos';
      case 'desactivar':
        return 'Desactiva la verificación en dos pasos';
      default:
        return 'Guarda tus códigos de recuperación';
    }
  });

  /** Carga el estado de seguridad al crear el componente. */
  constructor() {
    this.cargar();
  }

  /** Consulta y refresca el estado de las protecciones de la cuenta. */
  protected cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(null);
    this.api.estado().subscribe({
      next: (estado) => {
        this.estado.set(estado);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.errorCarga.set(mensajeDeError(error, 'No pudimos revisar la seguridad de tu cuenta.'));
        this.cargando.set(false);
      },
    });
  }

  /** Pide confirmación y reenvía el enlace de validación del correo actual. */
  protected async reenviarConfirmacion(): Promise<void> {
    const correo = this.auth.usuario()?.correo;
    if (!correo || this.reenviando()) {
      return;
    }
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Enviar el enlace de confirmación?',
      mensaje: `Te enviaremos un enlace a ${correo}. El anterior dejará de funcionar.`,
      aceptar: 'Sí, enviar enlace',
    });
    if (!confirmado) {
      return;
    }
    this.reenviando.set(true);
    this.authApi.reenviarConfirmacion(correo).subscribe({
      next: () => {
        this.reenviando.set(false);
        this.toast.mostrar(`Enviamos el enlace a ${correo}. Revisa tu bandeja de entrada.`, 'ok');
      },
      error: (error: unknown) => {
        this.reenviando.set(false);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  /** Paso 1 de activar: la API genera la clave y el QR (aún sin activar nada). */
  protected empezarActivacion(): void {
    if (this.procesando()) {
      return;
    }
    this.procesando.set(true);
    this.api.iniciarMfa().subscribe({
      next: (configuracion) => {
        this.procesando.set(false);
        this.configuracion.set(configuracion);
        this.abrir('qr');
      },
      error: (error: unknown) => {
        this.procesando.set(false);
        this.toast.mostrar(mensajeDeError(error), 'err');
        this.cargar();
      },
    });
  }

  /** Abre la ventana para reemplazar los códigos de recuperación. */
  protected abrirRegenerar(): void {
    this.abrir('regenerar');
  }

  /** Abre la ventana para desactivar la verificación en dos pasos. */
  protected abrirDesactivar(): void {
    this.abrir('desactivar');
  }

  /** Devuelve el mensaje de validación del código o de la contraseña de la ventana. */
  protected errorCampo(campo: 'codigo' | 'claveActual'): string | null {
    if (!this.intentado()) {
      return null;
    }
    const valor = this.form.controls[campo].value;
    if (campo === 'claveActual') {
      return valor === '' ? 'Escribe tu contraseña.' : null;
    }
    if (valor.trim() === '') {
      return this.paso() === 'desactivar'
        ? 'Escribe el código de tu aplicación o un código de recuperación.'
        : 'Escribe el código de 6 dígitos de tu aplicación.';
    }
    const patron = this.paso() === 'desactivar' ? CODIGO_APP_O_RECUPERACION : CODIGO_APP;
    return patron.test(valor) ? null : 'Revisa el código: el de la aplicación tiene 6 dígitos.';
  }

  /** Botón principal de la ventana: activar, generar códigos o desactivar (cada uno se confirma). */
  protected async continuar(event: Event): Promise<void> {
    event.preventDefault();
    this.intentado.set(true);
    this.errorVentana.set(null);
    const paso = this.paso();
    if (
      this.procesando() ||
      this.errorCampo('codigo') ||
      (paso === 'desactivar' && this.errorCampo('claveActual'))
    ) {
      return;
    }
    const codigo = this.form.controls.codigo.value.replace(/\s+/g, '').toUpperCase();
    if (paso === 'qr') {
      await this.ejecutar(
        {
          titulo: '¿Activar la verificación en dos pasos?',
          mensaje:
            'Desde ahora, al iniciar sesión te pediremos tu contraseña y el código de tu aplicación.',
          aceptar: 'Sí, activar',
        },
        this.api.confirmarMfa(codigo),
        'Activaste la verificación en dos pasos.',
      );
    } else if (paso === 'regenerar') {
      await this.ejecutar(
        {
          titulo: '¿Generar códigos nuevos?',
          mensaje: 'Los códigos de recuperación que tenías dejarán de funcionar.',
          aceptar: 'Sí, generar códigos',
        },
        this.api.regenerarCodigos(codigo),
        'Generaste códigos de recuperación nuevos.',
      );
    } else if (paso === 'desactivar') {
      const confirmado = await this.confirm.preguntar({
        titulo: '¿Desactivar la verificación en dos pasos?',
        mensaje:
          'Tu cuenta quedará protegida solo con la contraseña y tus códigos de recuperación dejarán de servir.',
        aceptar: 'Sí, desactivar',
        peligro: true,
      });
      if (!confirmado) {
        return;
      }
      this.procesando.set(true);
      this.api.desactivarMfa(this.form.controls.claveActual.value, codigo).subscribe({
        next: () => {
          this.procesando.set(false);
          this.alCambiarVentana(false);
          this.toast.mostrar('Desactivaste la verificación en dos pasos.', 'info');
        },
        error: (error: unknown) => this.alFallar(error),
      });
    }
  }

  /** Copia un valor sensible al portapapeles e informa el resultado. */
  protected async copiar(texto: string, aviso: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.toast.mostrar(aviso, 'ok');
    } catch {
      this.toast.mostrar('No pudimos copiar. Selecciona el texto y cópialo a mano.', 'err');
    }
  }

  /** Copia todos los códigos de recuperación que se muestran una sola vez. */
  protected copiarCodigos(): Promise<void> {
    return this.copiar(this.codigos().join('\n'), 'Copiamos tus códigos de recuperación.');
  }

  /** Descarga los códigos de recuperación en un archivo de texto local. */
  protected descargarCodigos(): void {
    const correo = this.auth.usuario()?.correo ?? '';
    const contenido = [
      `${this.nombreApp} · Códigos de recuperación`,
      correo,
      '',
      'Cada código sirve una sola vez para entrar si no tienes tu aplicación de autenticación.',
      'Guárdalos en un lugar seguro y no los compartas.',
      '',
      ...this.codigos(),
      '',
    ].join('\r\n');
    descargarTexto(`${this.nombreApp}-codigos-recuperacion.txt`, contenido);
  }

  /** Cierra la ventana de códigos solo si la persona confirmó que los guardó. */
  protected terminar(): void {
    if (!this.guardados()) {
      this.errorVentana.set('Marca la casilla cuando hayas guardado tus códigos.');
      return;
    }
    this.alCambiarVentana(false);
  }

  /** Al cerrar la ventana (también con Escape o la X) se olvidan la clave y los códigos mostrados. */
  protected alCambiarVentana(abierta: boolean): void {
    const estabaAbierta = this.ventana();
    this.ventana.set(abierta);
    if (!abierta && estabaAbierta) {
      this.configuracion.set(null);
      this.codigos.set([]);
      this.form.reset();
      this.cargar();
    }
  }

  /** Prepara y abre la ventana MFA en el paso solicitado. */
  private abrir(paso: Paso): void {
    this.paso.set(paso);
    this.form.reset();
    this.intentado.set(false);
    this.errorVentana.set(null);
    this.guardados.set(false);
    this.ventana.set(true);
    queueMicrotask(() =>
      document.getElementById(paso === 'desactivar' ? 'mfa-clave' : 'mfa-codigo')?.focus(),
    );
  }

  /** Confirma una acción sensible de MFA y muestra los códigos resultantes. */
  private async ejecutar(
    pregunta: { titulo: string; mensaje: string; aceptar: string },
    accion: Observable<CodigosRecuperacion>,
    aviso: string,
  ): Promise<void> {
    if (!(await this.confirm.preguntar(pregunta))) {
      return;
    }
    this.procesando.set(true);
    accion.subscribe({
      next: ({ codigos }) => {
        this.procesando.set(false);
        this.configuracion.set(null);
        this.codigos.set(codigos);
        this.guardados.set(false);
        this.errorVentana.set(null);
        this.paso.set('codigos');
        this.toast.mostrar(aviso, 'ok');
      },
      error: (error: unknown) => this.alFallar(error),
    });
  }

  /** Muestra un error de MFA y permite volver a escribir el código. */
  private alFallar(error: unknown): void {
    this.procesando.set(false);
    const errores = erroresPorCampo(error);
    this.errorVentana.set(errores['codigo'] ?? errores['claveActual'] ?? mensajeDeError(error));
    this.form.controls.codigo.reset();
    this.intentado.set(false);
  }
}
