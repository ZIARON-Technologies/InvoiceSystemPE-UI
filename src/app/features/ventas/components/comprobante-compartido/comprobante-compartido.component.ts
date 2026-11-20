import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { ComprobanteCompartidoPublico } from '../../../../core/models/comprobante.model';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { guardarArchivo } from '../../../../core/utils/archivos';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Pantalla sin sesión que muestra la información mínima de un comprobante compartido mediante token temporal. */
@Component({
  selector: 'app-comprobante-compartido',
  imports: [CurrencyPipe, DatePipe, IconComponent],
  templateUrl: './comprobante-compartido.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComprobanteCompartidoComponent {
  private readonly api = inject(ComprobantesApi);
  private readonly route = inject(ActivatedRoute);

  protected readonly comprobante = signal<ComprobanteCompartidoPublico | null>(null);
  protected readonly cargando = signal(true);
  protected readonly noDisponible = signal(false);
  protected readonly descargando = signal(false);
  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';

  constructor() {
    this.api.obtenerCompartido(this.token).subscribe({
      next: (comprobante) => {
        this.comprobante.set(comprobante);
        this.cargando.set(false);
      },
      error: () => {
        this.noDisponible.set(true);
        this.cargando.set(false);
      },
    });
  }

  /** Descarga el PDF solo cuando el token temporal sigue siendo válido. */
  protected descargarPdf(): void {
    if (this.descargando()) {
      return;
    }
    this.descargando.set(true);
    this.api.descargarPdfCompartido(this.token).subscribe({
      next: (respuesta) => {
        this.descargando.set(false);
        guardarArchivo(respuesta, 'comprobante-electronico.pdf');
      },
      error: () => {
        this.descargando.set(false);
        this.noDisponible.set(true);
      },
    });
  }
}
