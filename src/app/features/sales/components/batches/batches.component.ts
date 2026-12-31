import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { SunatBatch, DOCUMENT_TYPE_NAME } from '../../../../core/models/document.model';
import { BatchesApi } from '../../../../core/services/api/batches.api';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Resúmenes diarios y comunicaciones de baja, con su ticket y resultado SUNAT. */
@Component({
  selector: 'app-batches',
  imports: [DatePipe, IconComponent],
  templateUrl: './batches.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BatchesComponent {
  private readonly api = inject(BatchesApi);
  protected readonly batches = signal<SunatBatch[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  // Filtros (en el navegador: la lista llega completa).
  protected readonly type = signal<'' | 'RA' | 'RC'>('');
  protected readonly status = signal<'' | 'InProcess' | 'Accepted' | 'Rejected'>('');
  protected readonly search = signal('');
  protected readonly filtered = computed(() => !!(this.type() || this.status() || this.search()));
  /** Lotes filtrados, del más reciente al más antiguo. */
  protected readonly visibles = computed(() => {
    const text = this.search().trim().toUpperCase();
    return this.batches().filter(
      (l) =>
        (!this.type() || l.type === this.type()) &&
        (!this.status() ||
          (this.status() === 'InProcess'
            ? ['Generated', 'Sent', 'SubmissionError'].includes(l.status)
            : l.status === this.status())) &&
        (!text ||
          l.identifier.toUpperCase().includes(text) ||
          (l.documents ?? []).some((c) => matchesNumber(c.seriesNumber, text))),
    );
  });

  constructor() {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (batches) => {
        this.batches.set(batches);
        this.error.set(null);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, 'No pudimos cargar los resúmenes y bajas.'));
        this.loading.set(false);
      },
    });
  }

  protected filter(field: 'type' | 'status' | 'search', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (field === 'type') {
      this.type.set(value as '' | 'RA' | 'RC');
    } else if (field === 'status') {
      this.status.set(value as '' | 'InProcess' | 'Accepted' | 'Rejected');
    } else {
      this.search.set(value);
    }
  }

  protected clear(): void {
    this.type.set('');
    this.status.set('');
    this.search.set('');
  }

  /** Mensaje bajo el estado: al aceptar, el texto propio de una anulación (los lotes antiguos guardaron otro). */
  protected message(batch: SunatBatch): string | null {
    return batch.status === 'Accepted'
      ? 'SUNAT aceptó la anulación. El comprobante quedó anulado.'
      : batch.sunatMessage;
  }

  protected label(batch: SunatBatch): string {
    return batch.type === 'RA' ? 'Comunicación de baja' : 'Resumen diario';
  }

  /** "Factura electrónica" → "Factura": en la tabla basta el tipo corto. */
  protected shortType(documentType: string): string {
    return (DOCUMENT_TYPE_NAME[documentType] ?? 'Comprobante').replace(' electrónica', '');
  }

  /** Estado en palabras del usuario (la API usa los nombres internos). */
  protected statusText(batch: SunatBatch): string {
    switch (batch.status) {
      case 'Generated':
        return 'Por enviar';
      case 'Sent':
        return 'En proceso en SUNAT';
      case 'SubmissionError':
        return 'Error de envío (se reintenta)';
      default:
        return batch.status;
    }
  }
}

/**
 * "F001-3", "F001-00000003" o "f001 3" encuentran F001-00000003: se comparan serie y número sin los ceros de relleno.
 */
function matchesNumber(seriesNumber: string, text: string): boolean {
  const [series, number] = seriesNumber.split('-');
  const searched = /^([A-Z0-9]{4})[-\s]*0*(\d+)$/.exec(text);
  if (searched) {
    return series === searched[1] && Number(number) === Number(searched[2]);
  }
  return seriesNumber.includes(text);
}
