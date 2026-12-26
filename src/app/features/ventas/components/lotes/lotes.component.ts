import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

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
