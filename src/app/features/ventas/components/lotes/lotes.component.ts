import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { LoteSunat, NOMBRE_TIPO_COMPROBANTE } from '../../../../core/models/comprobante.model';
import { LotesApi } from '../../../../core/services/api/lotes.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Resúmenes diarios y comunicaciones de baja, con su ticket y resultado SUNAT. */
@Component({
  selector: 'app-lotes',
  imports: [DatePipe, IconComponent],
  templateUrl: './lotes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LotesComponent {
  private readonly api = inject(LotesApi);
  protected readonly lotes = signal<LoteSunat[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  // Filtros (en el navegador: la lista llega completa).
  protected readonly tipo = signal<'' | 'RA' | 'RC'>('');
  protected readonly estado = signal<'' | 'EnProceso' | 'Aceptado' | 'Rechazado'>('');
  protected readonly buscar = signal('');
  protected readonly filtrado = computed(() => !!(this.tipo() || this.estado() || this.buscar()));
  /** Lotes filtrados, del más reciente al más antiguo. */
  protected readonly visibles = computed(() => {
    const texto = this.buscar().trim().toUpperCase();
    return this.lotes().filter(
      (l) =>
        (!this.tipo() || l.tipo === this.tipo()) &&
        (!this.estado() ||
          (this.estado() === 'EnProceso'
            ? ['Generado', 'Enviado', 'ErrorEnvio'].includes(l.estado)
            : l.estado === this.estado())) &&
        (!texto ||
          l.identificador.toUpperCase().includes(texto) ||
          (l.comprobantes ?? []).some((c) => coincideNumero(c.serieNumero, texto))),
    );
  });

  constructor() {
    this.recargar();
  }

  protected recargar(): void {
    this.cargando.set(true);
    this.api.listar().subscribe({
      next: (lotes) => {
        this.lotes.set(lotes);
        this.error.set(null);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos cargar los resúmenes y bajas.'));
        this.cargando.set(false);
      },
    });
  }

  protected filtrar(campo: 'tipo' | 'estado' | 'buscar', event: Event): void {
    const valor = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (campo === 'tipo') {
      this.tipo.set(valor as '' | 'RA' | 'RC');
    } else if (campo === 'estado') {
      this.estado.set(valor as '' | 'EnProceso' | 'Aceptado' | 'Rechazado');
    } else {
      this.buscar.set(valor);
    }
  }

  protected limpiar(): void {
    this.tipo.set('');
    this.estado.set('');
    this.buscar.set('');
  }

  /** Mensaje bajo el estado: al aceptar, el texto propio de una anulación (los lotes antiguos guardaron otro). */
  protected mensaje(lote: LoteSunat): string | null {
    return lote.estado === 'Aceptado'
      ? 'SUNAT aceptó la anulación. El comprobante quedó anulado.'
      : lote.sunatMensaje;
  }

  protected etiqueta(lote: LoteSunat): string {
    return lote.tipo === 'RA' ? 'Comunicación de baja' : 'Resumen diario';
  }

  /** "Factura electrónica" → "Factura": en la tabla basta el tipo corto. */
  protected tipoCorto(tipoDocumento: string): string {
    return (NOMBRE_TIPO_COMPROBANTE[tipoDocumento] ?? 'Comprobante').replace(' electrónica', '');
  }

  /** Estado en palabras del usuario (la API usa los nombres internos). */
  protected textoEstado(lote: LoteSunat): string {
    switch (lote.estado) {
      case 'Generado':
        return 'Por enviar';
      case 'Enviado':
        return 'En proceso en SUNAT';
      case 'ErrorEnvio':
        return 'Error de envío (se reintenta)';
      default:
        return lote.estado;
    }
  }
}

/**
 * "F001-3", "F001-00000003" o "f001 3" encuentran F001-00000003: se comparan serie y número sin los ceros de relleno.
 */
function coincideNumero(serieNumero: string, texto: string): boolean {
  const [serie, numero] = serieNumero.split('-');
  const buscado = /^([A-Z0-9]{4})[-\s]*0*(\d+)$/.exec(texto);
  if (buscado) {
    return serie === buscado[1] && Number(numero) === Number(buscado[2]);
  }
  return serieNumero.includes(texto);
}
