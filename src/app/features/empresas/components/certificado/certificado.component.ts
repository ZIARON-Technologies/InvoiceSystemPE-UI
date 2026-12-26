import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { CertificadoApi, CredencialEmpresa } from '../../../../core/services/api/certificado.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

type CampoCertificado = 'usuarioSol' | 'claveSol' | 'certificado' | 'claveCertificado';

/** Configuración segura del certificado y las credenciales SOL de la empresa activa. */
@Component({
  selector: 'app-certificado',
  imports: [ReactiveFormsModule, IconComponent],
  templateUrl: './certificado.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CertificadoComponent {
  private readonly api = inject(CertificadoApi);
  /** Avisa que las credenciales quedaron guardadas (el asistente de inicio pasa al siguiente paso). */
  readonly guardado = output<void>();
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly archivoInput = viewChild<ElementRef<HTMLInputElement>>('archivoInput');

  protected readonly actual = signal<CredencialEmpresa | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly archivoSeleccionado = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    usuarioSol: ['', Validators.required],
    claveSol: ['', Validators.required],
    certificado: ['', Validators.required],
    claveCertificado: ['', Validators.required],
  });

  private base64 = '';

  /** Estado útil para orientar la renovación antes de que el certificado impida emitir. */
  protected estadoVencimiento(): 'sin-configurar' | 'vigente' | 'proximo' | 'vencido' {
    const credencial = this.actual();
    if (!credencial?.configurada) {
      return 'sin-configurar';
    }
    if (!credencial.certificadoVence) {
      return 'vigente';
    }
    const dias = Math.ceil(
      (new Date(credencial.certificadoVence).getTime() - Date.now()) / (24 * 60 * 60 * 1000),
    );
    if (dias < 0) {
      return 'vencido';
    }
    return dias <= 60 ? 'proximo' : 'vigente';
  }

  /** Mensaje breve que muestra la fecha conocida del certificado sin revelar información sensible. */
  protected avisoVencimiento(): string {
    const vence = this.actual()?.certificadoVence;
    if (!vence) {
      return '';
    }
    const fecha = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' }).format(new Date(vence));
    return this.estadoVencimiento() === 'vencido'
      ? `El certificado venció el ${fecha}. Actualízalo antes de emitir.`
      : `El certificado vence el ${fecha}. Te recomendamos actualizarlo con anticipación.`;
  }

  constructor() {
    this.api.obtener().subscribe({
      next: (credencial) => this.actual.set(credencial),
      error: (error: unknown) => this.error.set(mensajeDeError(error)),
    });
  }

  protected archivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) {
      return;
    }
    if (!/\.pfx$/i.test(archivo.name)) {
      this.base64 = '';
      this.archivoSeleccionado.set(null);
      this.form.controls.certificado.setValue('');
      input.value = '';
      this.error.set('Selecciona un certificado digital con extensión .pfx.');
      return;
    }

    this.error.set(null);
    const lector = new FileReader();
    lector.onload = () => {
      this.base64 = (lector.result as string).split(',')[1] ?? '';
      this.archivoSeleccionado.set(archivo.name);
      this.form.controls.certificado.setValue(archivo.name);
    };
    lector.readAsDataURL(archivo);
  }

  protected errorCampo(campo: CampoCertificado): string | null {
    const control = this.form.controls[campo];
    return this.enviado() && control.invalid ? 'Este dato es obligatorio.' : null;
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    this.error.set(null);
    if (this.form.invalid || !this.base64 || this.guardando()) {
      return;
    }

    const valor = this.form.getRawValue();
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Guardar certificado digital?',
      mensaje:
        'Las credenciales se guardarán cifradas en Azure Key Vault y no podrán verse nuevamente.',
      aceptar: 'Sí, guardar certificado',
    });
    if (!confirmado) {
      return;
    }

    this.guardando.set(true);
    this.api
      .guardar({
        usuarioSol: valor.usuarioSol,
        claveSol: valor.claveSol,
        certificadoBase64: this.base64,
        claveCertificado: valor.claveCertificado,
      })
      .subscribe({
        next: (credencial) => {
          this.actual.set(credencial);
          this.base64 = '';
          this.archivoSeleccionado.set(null);
          const archivoInput = this.archivoInput();
          if (archivoInput) {
            archivoInput.nativeElement.value = '';
          }
          this.form.reset();
          this.enviado.set(false);
          this.guardando.set(false);
          this.toast.mostrar('Certificado guardado de forma segura.', 'ok');
          this.guardado.emit();
        },
        error: (error: unknown) => {
          this.guardando.set(false);
          this.error.set(mensajeDeError(error));
        },
      });
  }
}
