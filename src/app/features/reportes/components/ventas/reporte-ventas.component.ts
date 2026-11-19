import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { ReporteVentas } from '../../../../core/models/panel.model';
import { PanelApi } from '../../../../core/services/api/panel.api';
import { AlertService } from '../../../../core/services/ui/alert.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { DateRangePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

type Rango = { start: string | null; end: string | null };

/** Reporte real de ventas y descarga compatible con Excel. */
@Component({
  selector: 'app-reporte-ventas',
  imports: [DecimalPipe, ReactiveFormsModule, DateRangePickerComponent, IconComponent],
  templateUrl: './reporte-ventas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReporteVentasComponent {
  private readonly api = inject(PanelApi);
  private readonly alertas = inject(AlertService);
  protected readonly reporte = signal<ReporteVentas | null>(null);
  protected readonly cargando = signal(false);
  protected readonly exportando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly hoy = fechaIso(new Date());
  protected readonly form = new FormGroup({
    rango: new FormControl<Rango>(rangoDelMes(), { validators: Validators.required }),
  });

  constructor() {
    this.consultar();
  }

  protected consultar(): void {
    const rango = this.form.controls.rango.value;
    if (!rango?.start || !rango.end) {
      this.error.set('Elige la fecha inicial y final del reporte.');
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.api.obtenerVentas(rango.start, rango.end).subscribe({
      next: (reporte) => {
        this.reporte.set(reporte);
        this.cargando.set(false);
      },
      error: (error) => {
        this.error.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  protected exportar(): void {
    const rango = this.form.controls.rango.value;
    if (!rango?.start || !rango.end) {
      return;
    }
    this.exportando.set(true);
    this.api.exportarVentas(rango.start, rango.end).subscribe({
      next: (respuesta) => {
        const url = URL.createObjectURL(respuesta.body!);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `registro-ventas-${rango.start}-${rango.end}.csv`;
        enlace.click();
        URL.revokeObjectURL(url);
        this.exportando.set(false);
        this.alertas.success(undefined, 'Puedes abrir el archivo con Excel.', 'Reporte descargado');
      },
      error: (error) => {
        this.exportando.set(false);
        this.alertas.error(undefined, mensajeDeError(error), 'No pudimos descargar el reporte');
      },
    });
  }
}

function fechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}
function rangoDelMes(): Rango {
  const hoy = new Date();
  return { start: fechaIso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), end: fechaIso(hoy) };
}
