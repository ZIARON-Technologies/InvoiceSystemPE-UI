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
  EnlaceCompartidoComprobante,
  NOMBRE_TIPO_COMPROBANTE,
  REGIMENES_PERCEPCION,
  TIPOS_OPERACION_FACTURA,
  esExportacion,
  mensajeResultado,
  vistaEstado,
} from '../../../../core/models/comprobante.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { guardarArchivoComo, marcaDeTiempo } from '../../../../core/utils/archivos';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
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
  protected readonly modalCorreoAbierto = signal(false);
  protected readonly correoDestino = signal('');
  protected readonly enviandoCorreo = signal(false);
  protected readonly errorCorreo = signal<string | null>(null);
  protected readonly creandoEnlace = signal(false);
  protected readonly enlaceCompartido = signal<EnlaceCompartidoComprobante | null>(null);
  protected readonly modalEnlaceAbierto = signal(false);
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
      this.puedeEmitirEsteTipo(),
  );
  /** Anulación pedida y sin respuesta final de SUNAT: no se ofrece anular otra vez ni emitir notas. */
  protected readonly anulacionEnProceso = computed(
    () => this.comprobante().situacion?.anulacion === 'EnProceso',
  );
  /**
   * La API decide qué se puede hacer: baja dentro de los 7 días y sin notas vigentes; notas solo sobre una factura o
   * boleta aceptada que no esté anulada con una nota de crédito total, y la de crédito hasta su saldo.
   */
  protected readonly acciones = computed(() => this.comprobante().acciones ?? null);
  protected readonly puedeAnular = computed(
    () => !!this.acciones()?.puedeAnular && this.auth.tienePermiso(PERMISOS.comprobantesAnular),
  );
  protected readonly puedeEmitirNotaCredito = computed(
    () => !!this.acciones()?.puedeEmitirNotaCredito && this.auth.tienePermiso(PERMISOS.notasEmitir),
  );
  protected readonly puedeEmitirNotaDebito = computed(
    () => !!this.acciones()?.puedeEmitirNotaDebito && this.auth.tienePermiso(PERMISOS.notasEmitir),
  );
  /** Avisos de por qué no se ofrece la baja o las notas (sin repetir el mismo texto). */
  protected readonly avisosAcciones = computed(() => {
    const acciones = this.acciones();
    const avisos = [acciones?.motivoNoNotas, acciones?.motivoNoAnular].filter(
      (texto): texto is string => !!texto,
    );
    return [...new Set(avisos)];
  });
  /** Saldo para notas de crédito, solo si ya tiene alguna (si no, el saldo es el total y no hace falta decirlo). */
  protected readonly saldoParcial = computed(() => {
    const acciones = this.acciones();
    return acciones?.puedeEmitirNotaCredito && acciones.saldoNotaCredito < this.comprobante().total
      ? acciones.saldoNotaCredito
      : null;
  });
  /** Último día para la baja (dd/MM/yyyy), sin pasar por zonas horarias: llega como yyyy-MM-dd. */
  protected readonly plazoBaja = computed(() => {
    const hasta = this.puedeAnular() ? this.acciones()?.anularHasta : null;
    if (!hasta) {
      return null;
    }
    const [anio, mes, dia] = hasta.split('-');
    return `${dia}/${mes}/${anio}`;
  });
  /** Solo lo aceptado por SUNAT se envía al cliente. */
  protected readonly puedeEnviarCorreo = computed(
    () =>
      ['Aceptado', 'AceptadoConObservaciones'].includes(this.comprobante().estado) &&
      this.puedeEmitirEsteTipo(),
  );
  /** Reenviar o enviar por correo pide el permiso de emitir ese tipo: facturas y boletas, o notas. */
  private puedeEmitirEsteTipo(): boolean {
    return this.auth.tienePermiso(
      ['07', '08'].includes(this.comprobante().tipoDocumento)
        ? PERMISOS.notasEmitir
        : PERMISOS.comprobantesEmitir,
    );
  }
  protected readonly simbolo = computed(() =>
    this.comprobante().moneda === 'USD' ? 'US$ ' : 'S/ ',
  );

  /** Leyendas de las operaciones de la factura (anticipo, exportación, detracción, percepción y retención). */
  protected readonly operaciones = computed(() => {
    const c = this.comprobante();
    const dinero = (monto: number, simbolo: string) =>
      `${simbolo}${monto.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const lineas: string[] = [];
    if (c.esAnticipo) {
      lineas.push('Factura por un anticipo recibido.');
    }
    for (const a of c.anticipos ?? []) {
      lineas.push(`Anticipo descontado: ${a.serieNumero} por ${dinero(a.total, this.simbolo())}.`);
    }
    if (esExportacion(c.tipoOperacion)) {
      const tipo = TIPOS_OPERACION_FACTURA.find((o) => o.codigo === c.tipoOperacion)?.nombre;
      lineas.push(`${tipo ?? 'Exportación'}: sin IGV.`);
    }
    if (c.tipoCambio && c.moneda !== 'PEN') {
      lineas.push(`Tipo de cambio: S/ ${c.tipoCambio.toFixed(3)}.`);
    }
    if (c.detraccion) {
      const d = c.detraccion;
      lineas.push(
        `Detracción ${d.porcentaje} % (bien o servicio ${d.codigo}): ${dinero(d.monto, 'S/ ')} a la cuenta ${d.cuenta} del Banco de la Nación.`,
      );
    }
    if (c.percepcion) {
      const p = c.percepcion;
      const regimen = REGIMENES_PERCEPCION.find((r) => r.codigo === p.codigo)?.nombre ?? p.codigo;
      lineas.push(
        `Percepción (${regimen}): ${dinero(p.monto, 'S/ ')}. Total a cobrar con percepción: ${dinero(p.total, 'S/ ')}.`,
      );
    }
    if (c.retencion) {
      lineas.push(
        `Retención del IGV ${c.retencion.porcentaje} %: ${dinero(c.retencion.monto, this.simbolo())}.`,
      );
    }
    return lineas;
  });

  protected afectacion(codigo: string): string {
    return AFECTACIONES_IGV.find((a) => a.codigo === codigo)?.nombre ?? codigo;
  }

  /**
   * Nombre único por descarga: tipo, número, formato y la fecha y hora en que se descarga
   * ("Factura_F001-00000002_A4_2026-12-26_15-31-45.pdf").
   */
  private nombreDescarga(formato: string, extension: string): string {
    const tipo =
      (
        {
          '01': 'Factura',
          '03': 'Boleta',
          '07': 'Nota-de-credito',
          '08': 'Nota-de-debito',
        } as Record<string, string>
      )[this.comprobante().tipoDocumento] ?? 'Comprobante';
    return `${tipo}_${this.comprobante().serieNumero}_${formato}_${marcaDeTiempo()}.${extension}`;
  }

  protected descargar(archivo: 'xml' | 'cdr'): void {
    const c = this.comprobante();
    this.api.descargar(c.idPublico, archivo).subscribe({
      next: (respuesta) =>
        guardarArchivoComo(
          respuesta,
          archivo === 'xml'
            ? this.nombreDescarga('XML', 'xml')
            : this.nombreDescarga('Constancia-SUNAT', 'zip'),
        ),
      error: (error: unknown) =>
        this.toast.mostrar(mensajeDeError(error, 'No pudimos descargar el archivo.'), 'err'),
    });
  }

  protected descargarPdf(formato: 'A4' | 'Ticket'): void {
    if (this.descargandoPdf()) {
      return;
    }
    // Descargar no cambia nada: no se confirma, para imprimir rápido tras la venta.
    const c = this.comprobante();
    this.descargandoPdf.set(true);
    this.api.descargarPdf(c.idPublico, formato).subscribe({
      next: (respuesta) => {
        this.descargandoPdf.set(false);
        guardarArchivoComo(
          respuesta,
          this.nombreDescarga(formato === 'A4' ? 'A4' : 'Ticket-80mm', 'pdf'),
        );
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
        mensaje: `Solicitarás la anulación de ${this.nombreTipo().toLowerCase()} ${c.serieNumero}. ${
          c.serieNumero.toUpperCase().startsWith('B')
            ? 'Se enviará a SUNAT en un resumen diario.'
            : 'Se enviará a SUNAT en una comunicación de baja.'
        }`,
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
        // Se vuelve a leer para mostrar "Anulación en proceso" y quitar las acciones que ya no aplican.
        this.api.obtener(c.idPublico).subscribe({
          next: (actual) => this.actualizado.emit(actual),
          error: () => undefined,
        });
      },
      error: (error: unknown) => {
        this.anulando.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos solicitar la anulación.'), 'err');
      },
    });
  }

  protected abrirCorreo(): void {
    this.correoDestino.set('');
    this.errorCorreo.set(null);
    this.modalCorreoAbierto.set(true);
    queueMicrotask(() => document.getElementById('correo-destino')?.focus());
  }

  protected actualizarCorreo(event: Event): void {
    this.correoDestino.set((event.target as HTMLInputElement).value);
    this.errorCorreo.set(null);
  }

  /** Envía el PDF y el XML al cliente (al correo escrito o, vacío, al registrado del cliente). Se confirma antes. */
  protected async enviarCorreo(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.enviandoCorreo()) {
      return;
    }
    const correo = this.correoDestino().trim();
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      this.errorCorreo.set('Ese correo no parece válido. Ejemplo: cliente@empresa.pe');
      return;
    }
    const c = this.comprobante();
    if (
      !(await this.confirm.preguntar({
        titulo: `¿Enviar ${this.nombreTipo().toLowerCase()} por correo?`,
        mensaje: `${c.serieNumero} llegará con el PDF y el XML a ${correo || 'el correo registrado del cliente'}.`,
        aceptar: 'Sí, enviar',
      }))
    ) {
      return;
    }
    this.enviandoCorreo.set(true);
    this.api.enviarPorCorreo(c.idPublico, correo || null).subscribe({
      next: (destino) => {
        this.enviandoCorreo.set(false);
        this.modalCorreoAbierto.set(false);
        this.toast.mostrar(`Enviamos ${c.serieNumero} a ${destino}.`, 'ok');
      },
      error: (error: unknown) => {
        this.enviandoCorreo.set(false);
        const errores = erroresPorCampo(error);
        this.errorCorreo.set(
          errores['correo'] ?? mensajeDeError(error, 'No pudimos enviar el correo.'),
        );
      },
    });
  }

  /** Crea un enlace temporal del comprobante aceptado tras confirmarlo con la persona usuaria. */
  protected async crearEnlaceCompartido(): Promise<void> {
    if (this.creandoEnlace()) {
      return;
    }
    const c = this.comprobante();
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Crear enlace para compartir?',
        mensaje: `Cualquier persona con el enlace podrá descargar el PDF de ${this.nombreTipo().toLowerCase()} ${c.serieNumero} hasta su vencimiento.`,
        aceptar: 'Sí, crear enlace',
      }))
    ) {
      return;
    }
    this.creandoEnlace.set(true);
    this.api.crearEnlaceCompartido(c.idPublico).subscribe({
      next: (enlace) => {
        this.creandoEnlace.set(false);
        this.enlaceCompartido.set(enlace);
        this.modalEnlaceAbierto.set(true);
      },
      error: (error: unknown) => {
        this.creandoEnlace.set(false);
        this.toast.mostrar(
          mensajeDeError(error, 'No pudimos crear el enlace para compartir.'),
          'err',
        );
      },
    });
  }

  /** Copia el enlace temporal para compartirlo por el canal que prefiera la persona usuaria. */
  protected copiarEnlace(): void {
    const enlace = this.enlaceCompartido();
    if (!enlace) {
      return;
    }
    navigator.clipboard?.writeText(enlace.urlDocumento).then(
      () => this.toast.mostrar('Enlace copiado.', 'ok'),
      () => this.toast.mostrar('No pudimos copiarlo. Selecciónalo y cópialo manualmente.', 'info'),
    );
  }

  /** Revoca el enlace mostrado y elimina el acceso público al PDF. */
  protected async revocarEnlace(): Promise<void> {
    const enlace = this.enlaceCompartido();
    if (!enlace) {
      return;
    }
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Revocar enlace compartido?',
        mensaje: 'El enlace dejará de funcionar de inmediato y no podrá recuperarse.',
        aceptar: 'Sí, revocar enlace',
        peligro: true,
      }))
    ) {
      return;
    }
    this.api.revocarEnlaceCompartido(this.comprobante().idPublico, enlace.id).subscribe({
      next: () => {
        this.modalEnlaceAbierto.set(false);
        this.enlaceCompartido.set(null);
        this.toast.mostrar('El enlace compartido fue revocado.', 'ok');
      },
      error: (error: unknown) =>
        this.toast.mostrar(mensajeDeError(error, 'No pudimos revocar el enlace.'), 'err'),
    });
  }
}
