import { DatePipe, DecimalPipe } from '@angular/common';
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
import { NOMBRE_TIPO_COMPROBANTE } from '../../../../core/models/comprobante.model';
import {
  CODIGO_TIPO_GUIA,
  GuiaRemisionDetalle,
  ParteGuiaRemision,
  numeroGuia,
  puedeEnviarGuia,
  UNIDADES_PESO,
  vistaEstadoGuia,
} from '../../../../core/models/guia-remision.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { CatalogosApi } from '../../../../core/services/api/catalogos.api';
import { GuiasRemisionApi } from '../../../../core/services/api/guias-remision.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { guardarArchivo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * Detalle de una guía de remisión (al emitirla y en la lista): semáforo de SUNAT, traslado, partes, recorrido,
 * transporte, documentos relacionados y bienes, con enviar o consultar a SUNAT y las descargas (PDF A4 o ticket, XML y CDR). El PDF lo
 * genera la API; aquí solo se descarga.
 */
@Component({
  selector: 'app-guia-remision-detalle',
  imports: [DatePipe, DecimalPipe, IconComponent],
  templateUrl: './guia-remision-detalle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuiaRemisionDetalleComponent {
  private readonly api = inject(GuiasRemisionApi);
  private readonly catalogos = inject(CatalogosApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly guia = input.required<GuiaRemisionDetalle>();
  /** La guía cambió (se envió o se consultó a SUNAT). */
  readonly actualizada = output<GuiaRemisionDetalle>();

  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly numero = computed(() => numeroGuia(this.guia()));
  protected readonly nombreTipo = computed(
    () => NOMBRE_TIPO_COMPROBANTE[CODIGO_TIPO_GUIA[this.guia().tipo]],
  );
  protected readonly vista = computed(() => vistaEstadoGuia(this.guia().estado));
  protected readonly puedeEnviar = computed(
    () =>
      puedeEnviarGuia(this.guia().estado) && this.auth.tienePermiso(PERMISOS.comprobantesEmitir),
  );
  /** Ya tiene ticket: el botón consulta la respuesta en lugar de volver a enviar. */
  protected readonly esperandoSunat = computed(() =>
    ['Enviada', 'PendienteEnvio'].includes(this.guia().estado),
  );
  protected readonly unidadPeso = computed(
    () => UNIDADES_PESO.find((u) => u.codigo === this.guia().unidadPeso)?.nombre ?? '',
  );

  protected readonly enviando = signal(false);
  protected readonly descargandoPdf = signal(false);
  private readonly motivos = signal<Record<string, string>>({});
  private readonly modalidades = signal<Record<string, string>>({});
  private readonly tiposRelacionados = signal<Record<string, string>>({});

  /** Partes de la guía que se muestran (las que vienen con datos), con su título. */
  protected readonly partes = computed(() => {
    const g = this.guia();
    return [
      { titulo: 'Remitente', parte: g.remitente },
      { titulo: 'Destinatario', parte: g.destinatario },
      { titulo: 'Proveedor', parte: g.proveedor },
      { titulo: 'Comprador', parte: g.comprador },
      { titulo: 'Paga el flete', parte: g.pagador },
    ].filter((p): p is { titulo: string; parte: ParteGuiaRemision } => !!p.parte);
  });

  constructor() {
    this.catalogos.obtener('20').subscribe({
      next: (c) =>
        this.motivos.set(Object.fromEntries(c.items.map((i) => [i.codigo, i.descripcion]))),
    });
    this.catalogos.obtener('61').subscribe({
      next: (c) =>
        this.tiposRelacionados.set(
          Object.fromEntries(c.items.map((i) => [i.codigo, i.descripcion])),
        ),
    });
    this.catalogos.obtener('18').subscribe({
      next: (c) =>
        this.modalidades.set(Object.fromEntries(c.items.map((i) => [i.codigo, i.descripcion]))),
    });
  }

  protected motivo(codigo: string | null): string {
    return codigo ? (this.motivos()[codigo] ?? codigo) : '';
  }

  protected modalidad(codigo: string | null): string {
    return codigo ? (this.modalidades()[codigo] ?? codigo) : '';
  }

  protected tipoRelacionado(codigo: string): string {
    return this.tiposRelacionados()[codigo] ?? codigo;
  }

  protected async enviar(): Promise<void> {
    if (this.enviando()) {
      return;
    }
    const g = this.guia();
    const consultar = this.esperandoSunat();
    if (
      !(await this.confirm.preguntar(
        consultar
          ? {
              titulo: '¿Consultar la respuesta de SUNAT?',
              mensaje: `Se consultará si SUNAT ya aceptó la guía ${this.numero()}.`,
              aceptar: 'Sí, consultar',
            }
          : {
              titulo: '¿Enviar la guía a SUNAT?',
              mensaje: `Se firmará y enviará la ${this.nombreTipo().toLowerCase()} ${this.numero()}.`,
              aceptar: 'Sí, enviar',
            },
      ))
    ) {
      return;
    }
    this.enviando.set(true);
    this.api.enviar(g.idPublico).subscribe({
      next: (actual) => {
        this.enviando.set(false);
        const vista = vistaEstadoGuia(actual.estado);
        this.toast.mostrar(
          `Guía ${numeroGuia(actual)}: ${vista.texto.toLowerCase()}.`,
          vista.clase === 'is-ok' ? 'ok' : vista.clase === 'is-err' ? 'err' : 'info',
        );
        this.actualizada.emit(actual);
      },
      error: (error: unknown) => {
        this.enviando.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos enviar la guía.'), 'err');
      },
    });
  }

  protected async descargarPdf(formato: 'A4' | 'Ticket'): Promise<void> {
    if (this.descargandoPdf()) {
      return;
    }
    if (
      !(await this.confirm.preguntar({
        titulo: 'Descargar representación impresa',
        mensaje: `Se generará el PDF ${formato === 'A4' ? 'A4' : 'para ticket de 80 mm'} de la guía ${this.numero()}.`,
        aceptar: 'Sí, descargar',
      }))
    ) {
      return;
    }
    this.descargandoPdf.set(true);
    this.api.descargarPdf(this.guia().idPublico, formato).subscribe({
      next: (respuesta) => {
        this.descargandoPdf.set(false);
        guardarArchivo(respuesta, `${this.numero()}-${formato}.pdf`);
      },
      error: (error: unknown) => {
        this.descargandoPdf.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos generar el PDF.'), 'err');
      },
    });
  }

  protected descargar(archivo: 'xml' | 'cdr'): void {
    this.api.descargar(this.guia().idPublico, archivo).subscribe({
      next: (respuesta) =>
        guardarArchivo(
          respuesta,
          archivo === 'xml' ? `${this.numero()}.xml` : `R-${this.numero()}.zip`,
        ),
      error: (error: unknown) =>
        this.toast.mostrar(mensajeDeError(error, 'No pudimos descargar el archivo.'), 'err'),
    });
  }
}
