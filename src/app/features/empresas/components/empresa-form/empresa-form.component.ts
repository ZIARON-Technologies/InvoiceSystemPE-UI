import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { DatosEmpresa, EmpresaDetalle, Ubigeo } from '../../../../core/models/empresa.model';
import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { rucValido } from '../../../../core/utils/ruc';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { UbigeoSelectComponent } from '../../../../shared/components/ubigeo-select/ubigeo-select.component';
import { EmpresaAccionesComponent } from '../empresa-acciones/empresa-acciones.component';

type Campo = keyof DatosEmpresa;

/**
 * Aviso cuando SUNAT reporta el RUC con baja o como no habido: con esa ficha no se pueden emitir comprobantes
 * electrónicos. Solo informa; quien registra decide.
 */
function avisoEstadoRuc(
  estado: string | null,
  condicion: string | null,
): { tipo: 'warn'; texto: string } | null {
  const est = (estado ?? '').trim().toUpperCase();
  const cond = (condicion ?? '').trim().toUpperCase();
  const problemas: string[] = [];
  if (est && est !== 'ACTIVO') {
    problemas.push(`estado ${est}`);
  }
  if (cond && cond !== 'HABIDO') {
    problemas.push(`condición ${cond}`);
  }
  return problemas.length === 0
    ? null
    : {
        tipo: 'warn',
        texto: `SUNAT reporta este RUC con ${problemas.join(' y ')}. Así no podrá emitir comprobantes electrónicos: revisa su ficha RUC antes de continuar.`,
      };
}

/**
 * Registrar una empresa o editar la empresa activa (/configuracion/empresa). Al registrarla, la sesión pasa a esa
 * empresa. En el asistente de inicio (`asistente`) se empieza por el RUC: con él se traen de SUNAT la razón social y
 * el domicilio, y recién entonces se muestran los demás campos (o al elegir "Completar a mano"); el contacto queda
 * plegado como opcional y, al registrarla, se avisa con `registrada` para pasar al siguiente paso.
 */
@Component({
  selector: 'app-empresa-form',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    UbigeoSelectComponent,
    EmpresaAccionesComponent,
  ],
  templateUrl: './empresa-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpresaFormComponent implements OnInit {
  private readonly api = inject(EmpresasApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  /** De la ruta (`data.modo`). */
  readonly modo = input<'registrar' | 'editar'>('registrar');
  /** Dentro del asistente de inicio: empieza por el RUC y avisa con `registrada` en vez de navegar. */
  readonly asistente = input(false);
  /** Empresa recién registrada en el asistente (la sesión ya trabaja con ella). */
  readonly registrada = output<EmpresaDetalle>();

  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly consultandoRuc = signal(false);
  /** Resultado de consultar el RUC: aviso si SUNAT no lo encontró o si no está activo y habido. */
  protected readonly avisoRuc = signal<{ tipo: 'warn' | 'err'; texto: string } | null>(null);
  /** Último RUC consultado, para no repetir la consulta al salir del campo sin cambiarlo. */
  private rucConsultado = '';
  protected readonly enviado = signal(false);
  protected readonly empresa = signal<EmpresaDetalle | null>(null);
  /** En el asistente, los campos después del RUC se muestran tras consultarlo o al pedir completarlos a mano. */
  private readonly datosAMano = signal(false);
  protected readonly mostrarDatos = computed(() => !this.asistente() || this.datosAMano());
  protected readonly ubigeoInicial = signal<Ubigeo | null>(null);
  protected readonly errorGeneral = signal<string | null>(null);
  /** Logo: el actual (o el elegido, para la vista previa) y lo que falta guardar al confirmar el formulario. */
  protected readonly logoVista = signal<string | null>(null);
  protected readonly errorLogo = signal<string | null>(null);
  private logoNuevo: string | null = null;
  private quitarLogo = false;

  protected readonly form = this.fb.nonNullable.group({
    ruc: [
      '',
      [Validators.required, (c: { value: string }) => (rucValido(c.value) ? null : { ruc: true })],
    ],
    razonSocial: ['', [Validators.required, Validators.maxLength(200)]],
    nombreComercial: ['', Validators.maxLength(200)],
    direccion: ['', [Validators.required, Validators.maxLength(250)]],
    urbanizacion: ['', Validators.maxLength(100)],
    ubigeo: ['', Validators.required],
    correo: ['', [Validators.email, Validators.maxLength(254)]],
    telefono: ['', Validators.pattern(/^\+?[0-9 ()-]{6,20}$/)],
    cuentaDetracciones: ['', Validators.pattern(/^\d[\d-]{4,29}$/)],
  });

  ngOnInit(): void {
    if (this.modo() === 'editar') {
      this.form.controls.ruc.disable();
      this.cargando.set(true);
      this.api.obtenerLogo().subscribe({
        next: (logo) =>
          this.logoVista.set(
            logo.contenidoBase64
              ? `data:${logo.tipoContenido};base64,${logo.contenidoBase64}`
              : null,
          ),
        error: () => undefined,
      });
      this.api.obtenerActual().subscribe({
        next: (empresa) => this.cargar(empresa),
        error: (error: unknown) => {
          this.cargando.set(false);
          this.errorGeneral.set(
            mensajeDeError(error, 'No pudimos cargar los datos de la empresa.'),
          );
        },
      });
    }
  }

  protected error(campo: Campo): string | null {
    return errorCampo(this.form.controls[campo], this.enviado(), MENSAJES[campo]);
  }

  protected soloDigitos(event: Event): void {
    const campo = event.target as HTMLInputElement;
    const limpio = campo.value.replace(/\D/g, '').slice(0, 11);
    if (limpio !== campo.value) {
      this.form.controls.ruc.setValue(limpio);
    }
  }

  protected consultarRuc(event?: Event): void {
    event?.preventDefault();
    if (this.modo() !== 'registrar' || this.consultandoRuc()) {
      return;
    }
    const ruc = this.form.controls.ruc.value.trim();
    if (!rucValido(ruc)) {
      this.avisoRuc.set(null);
      return;
    }
    if (ruc === this.rucConsultado && !event) {
      return;
    }
    this.rucConsultado = ruc;
    this.avisoRuc.set(null);
    this.consultandoRuc.set(true);
    this.api.consultarRuc(ruc).subscribe({
      next: (datos) => {
        this.form.patchValue({
          razonSocial: datos.razonSocial,
          direccion: datos.direccion ?? '',
          urbanizacion: datos.urbanizacion ?? '',
          ubigeo: datos.ubigeo ?? '',
        });
        if (datos.ubigeo && datos.distrito && datos.provincia && datos.departamento) {
          this.ubigeoInicial.set({
            codigo: datos.ubigeo,
            distrito: datos.distrito,
            provincia: datos.provincia,
            departamento: datos.departamento,
          });
        }
        this.avisoRuc.set(avisoEstadoRuc(datos.estado, datos.condicion));
        this.consultandoRuc.set(false);
        this.completarAMano(false);
      },
      error: (error: unknown) => {
        this.consultandoRuc.set(false);
        this.completarAMano(false);
        this.avisoRuc.set({
          tipo: 'err',
          texto:
            error instanceof HttpErrorResponse && error.status === 404
              ? 'No encontramos ese RUC en SUNAT. Revisa el número o completa los datos a mano.'
              : `${mensajeDeError(error, 'No pudimos consultar el RUC en SUNAT.')} Puedes completar los datos a mano.`,
        });
      },
    });
  }

  /** Muestra los demás campos del asistente; con `enfocar`, lleva el cursor a la razón social. */
  protected completarAMano(enfocar = true): void {
    this.datosAMano.set(true);
    if (enfocar) {
      setTimeout(() => document.getElementById('razonSocial')?.focus());
    }
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    this.errorGeneral.set(null);
    if (this.form.invalid) {
      this.datosAMano.set(true);
    }
    if (this.form.invalid || this.guardando()) {
      document.querySelector<HTMLElement>('.ui-input.is-invalid, .ui-input.ng-invalid')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const datos: DatosEmpresa = {
      ruc: v.ruc,
      razonSocial: v.razonSocial.trim(),
      nombreComercial: textoONull(v.nombreComercial),
      direccion: v.direccion.trim(),
      urbanizacion: textoONull(v.urbanizacion),
      ubigeo: v.ubigeo,
      correo: textoONull(v.correo),
      telefono: textoONull(v.telefono),
      cuentaDetracciones: textoONull(v.cuentaDetracciones),
    };

    const registrar = this.modo() === 'registrar';
    const confirmado = await this.confirm.preguntar(
      registrar
        ? {
            titulo: '¿Registrar la empresa?',
            mensaje: `Se registrará ${datos.razonSocial} (RUC ${datos.ruc}) y empezarás a trabajar con ella.`,
            aceptar: 'Sí, registrar',
          }
        : {
            titulo: '¿Guardar los cambios?',
            mensaje: `Se actualizarán los datos de ${datos.razonSocial}.`,
            aceptar: 'Sí, guardar',
          },
    );
    if (!confirmado) {
      return;
    }

    this.guardando.set(true);
    try {
      if (this.modo() === 'registrar') {
        const empresa = await firstValueFrom(this.api.registrar(datos));
        // La sesión pasa a la empresa nueva (el token lleva su perfil Administrador).
        await firstValueFrom(this.auth.cambiarEmpresa(empresa.idPublico));
        await this.guardarLogo();
        this.toast.mostrar(
          `Listo: ${empresa.razonSocial} quedó registrada y ya trabajas con ella`,
          'ok',
        );
        if (this.asistente()) {
          this.registrada.emit(empresa);
        } else {
          void this.router.navigateByUrl('/configuracion/inicio-guiado');
        }
      } else {
        const empresa = await firstValueFrom(this.api.actualizarActual(datos));
        await this.guardarLogo();
        // Renueva la sesión para que el header muestre el nombre actualizado.
        await firstValueFrom(this.auth.renovar());
        this.cargar(empresa);
        this.toast.mostrar('Guardamos los datos de la empresa.', 'ok');
      }
    } catch (error) {
      if (!aplicarErroresApi(this.form, error)) {
        this.errorGeneral.set(mensajeDeError(error));
      }
    } finally {
      this.guardando.set(false);
    }
  }

  /** PNG o JPG de hasta 500 KB; se guarda junto con los demás datos al confirmar. */
  protected elegirLogo(event: Event): void {
    const entrada = event.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    this.errorLogo.set(null);
    if (!archivo) {
      return;
    }
    if (!['image/png', 'image/jpeg'].includes(archivo.type) || archivo.size > 500 * 1024) {
      this.errorLogo.set('Elige una imagen PNG o JPG de hasta 500 KB.');
      return;
    }
    const lector = new FileReader();
    lector.onload = () => {
      const url = String(lector.result);
      this.logoVista.set(url);
      this.logoNuevo = url.substring(url.indexOf(',') + 1);
      this.quitarLogo = false;
      this.form.markAsDirty();
    };
    lector.readAsDataURL(archivo);
  }

  protected quitarLogoElegido(): void {
    this.logoVista.set(null);
    this.logoNuevo = null;
    this.quitarLogo = true;
    this.form.markAsDirty();
  }

  /** Aplica el cambio de logo pendiente (la sesión ya trabaja con la empresa). */
  private async guardarLogo(): Promise<void> {
    if (this.logoNuevo) {
      await firstValueFrom(this.api.guardarLogo(this.logoNuevo));
    } else if (this.quitarLogo) {
      await firstValueFrom(this.api.quitarLogo());
    }
    this.logoNuevo = null;
    this.quitarLogo = false;
  }

  private cargar(empresa: EmpresaDetalle): void {
    this.empresa.set(empresa);
    this.ubigeoInicial.set({
      codigo: empresa.ubigeo,
      departamento: empresa.departamento,
      provincia: empresa.provincia,
      distrito: empresa.distrito,
    });
    this.form.reset({
      ruc: empresa.ruc,
      razonSocial: empresa.razonSocial,
      nombreComercial: empresa.nombreComercial ?? '',
      direccion: empresa.direccion,
      urbanizacion: empresa.urbanizacion ?? '',
      ubigeo: empresa.ubigeo,
      correo: empresa.correo ?? '',
      telefono: empresa.telefono ?? '',
      cuentaDetracciones: empresa.cuentaDetracciones ?? '',
    });
    this.enviado.set(false);
    this.cargando.set(false);
  }
}

const MENSAJES: Record<Campo, Record<string, string>> = {
  ruc: {
    required: 'Escribe el RUC.',
    ruc: 'El RUC debe tener 11 dígitos válidos (empieza con 10, 15, 16, 17 o 20).',
  },
  razonSocial: {
    required: 'Escribe la razón social, como figura en SUNAT.',
    maxlength: 'Máximo 200 caracteres.',
  },
  nombreComercial: { maxlength: 'Máximo 200 caracteres.' },
  direccion: {
    required: 'Escribe la dirección del domicilio fiscal.',
    maxlength: 'Máximo 250 caracteres.',
  },
  urbanizacion: { maxlength: 'Máximo 100 caracteres.' },
  ubigeo: { required: 'Elige el distrito del domicilio fiscal.' },
  correo: {
    email: 'Escribe un correo válido. Ejemplo: ventas@empresa.pe',
    maxlength: 'Máximo 254 caracteres.',
  },
  telefono: { pattern: 'Escribe solo números (puede empezar con +).' },
  cuentaDetracciones: {
    pattern: 'Escribe la cuenta del Banco de la Nación: solo números y guiones.',
  },
};
