import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { PerfilAcceso, UsuarioEmpresa } from '../../../../core/models/seguridad.model';
import { SeguridadApi } from '../../../../core/services/api/seguridad.api';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { iniciales, nombreCompleto } from '../../../../core/utils/texto';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Usuarios con acceso a la empresa activa. Se agregan por correo: si la persona ya tiene cuenta recibe
 * el acceso al instante; si no, se crea con una contraseña temporal que se muestra una sola vez.
 * Nadie cambia ni quita su propio acceso, y la empresa conserva siempre un administrador activo (la API
 * lo controla).
 */
@Component({
  selector: 'app-usuarios',
  imports: [ReactiveFormsModule, DatePipe, RouterLink, IconComponent, ModalComponent],
  templateUrl: './usuarios.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsuariosComponent {
  private readonly api = inject(SeguridadApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  protected readonly session = inject(SessionService);

  protected readonly usuarios = signal<UsuarioEmpresa[]>([]);
  protected readonly perfiles = signal<PerfilAcceso[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly activos = computed(() => this.usuarios().filter((u) => u.activo).length);

  protected readonly nombreCompleto = nombreCompleto;
  protected readonly iniciales = (u: UsuarioEmpresa) => iniciales(nombreCompleto(u));

  // Agregar
  protected readonly agregando = signal(false);
  protected readonly guardandoNuevo = signal(false);
  protected readonly enviadoNuevo = signal(false);
  protected readonly nuevo = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    perfilIdPublico: ['', Validators.required],
    nombres: ['', Validators.maxLength(80)],
    apellidoPaterno: ['', Validators.maxLength(80)],
    apellidoMaterno: ['', Validators.maxLength(80)],
  });
  /** La API avisó que el correo aún no tiene cuenta: se piden nombres y apellidos. */
  protected readonly pideNombres = signal(false);
  /** Contraseña temporal (cuenta nueva o acceso restablecido): se muestra una sola vez. */
  protected readonly claveTemporal = signal<{
    correo: string;
    clave: string;
    restablecido?: boolean;
    verificacionDesactivada?: boolean;
  } | null>(null);
  protected readonly restableciendo = signal<string | null>(null);

  // Editar
  protected readonly editando = signal<UsuarioEmpresa | null>(null);
  protected readonly guardandoAcceso = signal(false);
  protected readonly acceso = this.fb.nonNullable.group({
    perfilIdPublico: ['', Validators.required],
    activo: [true],
  });

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(null);
    forkJoin({ usuarios: this.api.usuarios(), perfiles: this.api.perfiles() }).subscribe({
      next: ({ usuarios, perfiles }) => {
        this.usuarios.set(usuarios);
        this.perfiles.set(perfiles);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.errorCarga.set(mensajeDeError(error, 'No pudimos cargar los usuarios.'));
        this.cargando.set(false);
      },
    });
  }

  protected abrirNuevo(): void {
    const emisor = this.perfiles().find((p) => p.nombre === 'Vendedor') ?? this.perfiles()[0];
    this.nuevo.reset({
      correo: '',
      perfilIdPublico: emisor?.idPublico ?? '',
      nombres: '',
      apellidoPaterno: '',
      apellidoMaterno: '',
    });
    this.enviadoNuevo.set(false);
    this.pideNombres.set(false);
    this.agregando.set(true);
  }

  protected errorNuevo(
    campo: 'correo' | 'perfilIdPublico' | 'nombres' | 'apellidoPaterno' | 'apellidoMaterno',
  ): string | null {
    return errorCampo(this.nuevo.controls[campo], this.enviadoNuevo(), {
      required: campo === 'correo' ? 'Escribe el correo de la persona.' : 'Elige un perfil.',
      email: 'Ese correo no parece válido. Ejemplo: nombre@empresa.pe',
      maxlength: 'Máximo 80 caracteres.',
    });
  }

  protected async agregar(): Promise<void> {
    this.enviadoNuevo.set(true);
    if (this.nuevo.invalid || this.guardandoNuevo()) {
      return;
    }
    const v = this.nuevo.getRawValue();
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Dar acceso a este usuario?',
      mensaje: `${v.correo.trim()} podrá entrar a esta empresa con el perfil elegido.`,
      aceptar: 'Sí, dar acceso',
    });
    if (!confirmado) {
      return;
    }
    this.guardandoNuevo.set(true);
    this.api
      .agregarUsuario({
        correo: v.correo.trim(),
        perfilIdPublico: v.perfilIdPublico,
        nombres: textoONull(v.nombres),
        apellidoPaterno: textoONull(v.apellidoPaterno),
        apellidoMaterno: textoONull(v.apellidoMaterno),
      })
      .subscribe({
        next: ({ usuario, claveTemporal, invitacionEnviada }) => {
          this.guardandoNuevo.set(false);
          this.agregando.set(false);
          this.usuarios.update((lista) =>
            [...lista, usuario].sort((a, b) => a.nombres.localeCompare(b.nombres)),
          );
          if (claveTemporal) {
            this.claveTemporal.set({ correo: usuario.correo, clave: claveTemporal });
          } else if (invitacionEnviada) {
            this.toast.mostrar(
              `Listo: enviamos a ${usuario.correo} una invitación para que cree su contraseña. Si el enlace vence, puede usar «¿Olvidaste tu contraseña?».`,
              'ok',
            );
          } else {
            this.toast.mostrar(`Listo: ${usuario.nombres} ya tiene acceso a la empresa.`, 'ok');
          }
        },
        error: (error: unknown) => {
          this.guardandoNuevo.set(false);
          if (aplicarErroresApi(this.nuevo, error)) {
            // Si faltan nombres o apellidos es porque el correo aún no tiene cuenta.
            this.pideNombres.set(this.nuevo.controls.nombres.hasError('api') || this.pideNombres());
            return;
          }
          this.toast.mostrar(mensajeDeError(error), 'err');
        },
      });
  }

  protected async copiarClave(): Promise<void> {
    const dato = this.claveTemporal();
    if (!dato) {
      return;
    }
    try {
      await navigator.clipboard.writeText(dato.clave);
      this.toast.mostrar('Copiamos la contraseña temporal.', 'ok');
    } catch {
      this.toast.mostrar('No se pudo copiar. Selecciónala y cópiala a mano.', 'err');
    }
  }

  protected abrirEdicion(usuario: UsuarioEmpresa): void {
    this.acceso.reset({ perfilIdPublico: usuario.perfil.idPublico, activo: usuario.activo });
    this.editando.set(usuario);
  }

  protected async guardarAcceso(): Promise<void> {
    const usuario = this.editando();
    if (!usuario || this.guardandoAcceso()) {
      return;
    }
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Guardar el acceso?',
      mensaje: `Se actualizará el acceso de ${nombreCompleto(usuario)} a esta empresa.`,
      aceptar: 'Sí, guardar',
    });
    if (!confirmado) {
      return;
    }
    this.guardandoAcceso.set(true);
    this.api.actualizarAcceso(usuario.idPublico, this.acceso.getRawValue()).subscribe({
      next: (actualizado) => {
        this.guardandoAcceso.set(false);
        this.editando.set(null);
        this.usuarios.update((lista) =>
          lista.map((u) => (u.idPublico === actualizado.idPublico ? actualizado : u)),
        );
        this.toast.mostrar(`Acceso actualizado: ${nombreCompleto(actualizado)}`, 'ok');
      },
      error: (error: unknown) => {
        this.guardandoAcceso.set(false);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  /** Contraseña temporal nueva para quien perdió su contraseña o su teléfono (solo cuentas de esta cuenta). */
  protected async restablecer(usuario: UsuarioEmpresa): Promise<void> {
    if (this.restableciendo()) {
      return;
    }
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Restablecer el acceso?',
      mensaje: `${nombreCompleto(usuario)} recibirá una contraseña temporal nueva para crear la suya. Se cerrarán sus sesiones abiertas y, si tenía la verificación en dos pasos, se desactivará. Hazlo solo si confirmaste que es esa persona quien lo pide.`,
      aceptar: 'Sí, restablecer',
      peligro: true,
    });
    if (!confirmado) {
      return;
    }
    this.restableciendo.set(usuario.idPublico);
    this.api.restablecerAcceso(usuario.idPublico).subscribe({
      next: (resultado) => {
        this.restableciendo.set(null);
        this.usuarios.update((lista) =>
          lista.map((u) =>
            u.idPublico === usuario.idPublico ? { ...u, debeCambiarClave: true } : u,
          ),
        );
        this.claveTemporal.set({
          correo: usuario.correo,
          clave: resultado.claveTemporal,
          restablecido: true,
          verificacionDesactivada: resultado.verificacionDesactivada,
        });
      },
      error: (error: unknown) => {
        this.restableciendo.set(null);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  protected async quitar(usuario: UsuarioEmpresa): Promise<void> {
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Quitar el acceso?',
      mensaje: `${nombreCompleto(usuario)} ya no podrá entrar a ${this.session.empresaActiva()?.razonSocial}. Lo que registró (comprobantes, cambios) se conserva en el historial, y su cuenta y sus accesos a otras empresas no cambian. Puedes volver a darle acceso cuando quieras.`,
      aceptar: 'Sí, quitar acceso',
      peligro: true,
    });
    if (!confirmado) {
      return;
    }
    this.api.quitarAcceso(usuario.idPublico).subscribe({
      next: () => {
        this.usuarios.update((lista) => lista.filter((u) => u.idPublico !== usuario.idPublico));
        this.toast.mostrar(`Acceso quitado: ${nombreCompleto(usuario)}`, 'ok');
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }
}
