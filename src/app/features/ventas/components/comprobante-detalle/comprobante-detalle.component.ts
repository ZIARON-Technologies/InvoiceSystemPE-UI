import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { TIPO_DOCUMENTO_CORTO } from '../../../../core/models/cliente.model';
import {
  AFECTACIONES_IGV,
  ComprobanteDetalle,
  NOMBRE_TIPO_COMPROBANTE,
  mensajeResultado,
  vistaEstado,
} from '../../../../core/models/comprobante.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { guardarArchivo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/**
 * Detalle de un comprobante con su estado en SUNAT: mensaje claro, observaciones, ítems, totales y las
 * acciones de descargar (XML y constancia) y reenviar. Lo usan la pantalla de emitir (resultado) y la lista.
 */
@Component({
  selector: 'app-comprobante-detalle',
  imports: [RouterLink, IconComponent, ModalComponent, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './comprobante-detalle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComprobanteDetalleComponent {
  private readonly api = inject(ComprobantesApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  /** Comprobante a mostrar. */
  readonly comprobante = input.required<ComprobanteDetalle>();
  /** Se emite con el comprobante actualizado después de reenviarlo. */
  readonly actualizado = output<ComprobanteDetalle>();

  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly reenviando = signal(false);
  protected readonly descargandoPdf = signal(false);
  protected readonly anulando = signal(false);
  protected readonly modalAnularAbierto = signal(false);
  protected readonly motivoAnulacion = signal('');
  protected readonly nombreTipo = computed(
    () => NOMBRE_TIPO_COMPROBANTE[this.comprobante().tipoDocumento] ?? 'Comprobante',
  );
  protected readonly estado = computed(() =>
    vistaEstado(this.comprobante().estado, this.comprobante().proximoIntento),
  );
  /** Color del aviso de SUNAT: el mismo del semáforo. */
  protected readonly claseAviso = computed(() => this.estado().clase);
  protected readonly puedeReenviar = computed(
    () =>
      ['ErrorEnvio', 'PendienteEnvio'].includes(this.comprobante().estado) &&
      this.auth.tienePermiso(PERMISOS.comprobantesEmitir),
  );
  protected readonly puedeAnular = computed(
    () =>
      ['Aceptado', 'AceptadoConObservaciones'].includes(this.comprobante().estado) &&
      this.auth.tienePermiso(PERMISOS.comprobantesAnular),
  );
  protected readonly simbolo = computed(() =>
    this.comprobante().moneda === 'USD' ? 'US$ ' : 'S/ ',
  );

  protected afectacion(codigo: string): string {
    return AFECTACIONES_IGV.find((a) => a.codigo === codigo)?.nombre ?? codigo;
  }

  protected descargar(archivo: 'xml' | 'cdr'): void {
    const c = this.comprobante();
    this.api.descargar(c.idPublico, archivo).subscribe({
      next: (respuesta) =>
        guardarArchivo(
          respuesta,
          archivo === 'xml' ? `${c.serieNumero}.xml` : `R-${c.serieNumero}.zip`,
        ),
      error: (error: unknown) =>
        this.toast.mostrar(mensajeDeError(error, 'No pudimos descargar el archivo.'), 'err'),
    });
  }

  protected async descargarPdf(formato: 'A4' | 'Ticket'): Promise<void> {
    if (this.descargandoPdf()) {
      return;
    }
    const c = this.comprobante();
    if (
      !(await this.confirm.preguntar({
        titulo: 'Descargar representación impresa',
        mensaje: `Se generará el PDF ${formato === 'A4' ? 'A4' : 'para ticket de 80 mm'} de ${this.nombreTipo().toLowerCase()} ${c.serieNumero}.`,
        aceptar: 'Sí, descargar',
      }))
    ) {
      return;
    }
    this.descargandoPdf.set(true);
    this.api.descargarPdf(c.idPublico, formato).subscribe({
      next: (respuesta) => {
        this.descargandoPdf.set(false);
        guardarArchivo(respuesta, `${c.serieNumero}-${formato}.pdf`);
      },
      error: (error: unknown) => {
        this.descargandoPdf.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos generar el PDF.'), 'err');
      },
    });
  }

  protected reenviar(): void {
    if (this.reenviando()) {
      return;
    }
    this.reenviando.set(true);
    this.api.reenviar(this.comprobante().idPublico).subscribe({
      next: (actual) => {
        this.reenviando.set(false);
        const mensaje = mensajeResultado(actual);
        this.toast.mostrar(mensaje.texto, mensaje.aviso);
        this.actualizado.emit(actual);
      },
      error: (error: unknown) => {
        this.reenviando.set(false);
        this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  protected abrirAnulacion(): void {
    this.motivoAnulacion.set('');
    this.modalAnularAbierto.set(true);
  }

  protected actualizarMotivo(event: Event): void {
    this.motivoAnulacion.set((event.target as HTMLTextAreaElement).value);
  }

  protected async solicitarAnulacion(): Promise<void> {
    const motivo = this.motivoAnulacion().trim();
    if (!motivo || motivo.length > 100) {
      this.toast.mostrar('Escribe un motivo de hasta 100 caracteres.', 'err');
      return;
    }
    const c = this.comprobante();
    if (
      !(await this.confirm.preguntar({
        titulo: 'Confirmar anulación',
        mensaje: `Solicitarás la anulación de ${this.nombreTipo().toLowerCase()} ${c.serieNumero}. SUNAT procesará la comunicación o el resumen diario.`,
        aceptar: 'Sí, solicitar anulación',
        peligro: true,
      }))
    ) {
      return;
    }
    this.anulando.set(true);
    this.api.anular(c.idPublico, { motivo }).subscribe({
      next: () => {
        this.anulando.set(false);
        this.modalAnularAbierto.set(false);
        this.toast.mostrar(
          'La solicitud de anulación quedó registrada y será enviada a SUNAT.',
          'info',
        );
      },
      error: (error: unknown) => {
        this.anulando.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos solicitar la anulación.'), 'err');
      },
    });
  }
}
