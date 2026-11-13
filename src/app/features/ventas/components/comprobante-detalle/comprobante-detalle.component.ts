import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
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
import { guardarArchivo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Detalle de un comprobante con su estado en SUNAT: mensaje claro, observaciones, ítems, totales y las
 * acciones de descargar (XML y constancia) y reenviar. Lo usan la pantalla de emitir (resultado) y la lista.
 */
@Component({
  selector: 'app-comprobante-detalle',
  imports: [IconComponent, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './comprobante-detalle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComprobanteDetalleComponent {
  private readonly api = inject(ComprobantesApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  /** Comprobante a mostrar. */
  readonly comprobante = input.required<ComprobanteDetalle>();
  /** Se emite con el comprobante actualizado después de reenviarlo. */
  readonly actualizado = output<ComprobanteDetalle>();

  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly reenviando = signal(false);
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
}
