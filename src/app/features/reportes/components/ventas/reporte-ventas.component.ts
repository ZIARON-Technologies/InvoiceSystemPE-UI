import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { RouterLink } from '@angular/router';
import { vistaEstado } from '../../../../core/models/comprobante.model';
import { ReporteVentas } from '../../../../core/models/panel.model';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { FiltrosReporte, PanelApi } from '../../../../core/services/api/panel.api';
import { AlertService } from '../../../../core/services/ui/alert.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { guardarArchivo, guardarArchivoComo, marcaDeTiempo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { fechaCorta } from '../../../../core/utils/fechas';
import { DateRangePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

interface Rango {
  start: string | null;
  end: string | null;
}

/**
 * Reporte real de ventas y descargas del período: Excel (CSV), archivo SIRE (RVIE) del mes y un ZIP con los XML, CDR y
 * PDF de los comprobantes.
 */
@Component({
  selector: 'app-reporte-ventas',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink, DateRangePickerComponent, IconComponent],
  templateUrl: './reporte-ventas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReporteVentasComponent {
  private readonly api = inject(PanelApi);
  private readonly alertas = inject(AlertService);
  private readonly comprobantes = inject(ComprobantesApi);
  private readonly confirm = inject(ConfirmService);
  protected readonly descargando = signal<'sire' | 'zip' | null>(null);
  protected readonly reporte = signal<ReporteVentas | null>(null);
  protected readonly cargando = signal(false);
  protected readonly exportando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly hoy = fechaIso(new Date());
  protected readonly form = new FormGroup({
    rango: new FormControl<Rango>(rangoDelMes(), { validators: Validators.required }),
    tipoDocumento: new FormControl('', { nonNullable: true }),
    estado: new FormControl('', { nonNullable: true }),
  });
  protected readonly tipos = [
    { codigo: '01', nombre: 'Facturas' },
    { codigo: '03', nombre: 'Boletas' },
    { codigo: '07', nombre: 'Notas de crédito' },
    { codigo: '08', nombre: 'Notas de débito' },
  ];
  protected readonly estados = [
    { codigo: 'Aceptado', nombre: 'Aceptados' },
    { codigo: 'PendienteEnvio', nombre: 'Pendientes de SUNAT' },
    { codigo: 'Rechazado', nombre: 'Rechazados' },
    { codigo: 'Anulado', nombre: 'Anulados' },
  ];
  protected readonly vistaEstado = vistaEstado;
  /** Ruta del listado de cada tipo, para abrir el comprobante desde el reporte. */
  protected readonly rutas: Record<string, string> = {
    '01': '/ventas/comprobantes/facturas',
    '03': '/ventas/comprobantes/boletas',
    '07': '/ventas/comprobantes/notas-credito',
    '08': '/ventas/comprobantes/notas-debito',
  };

  private filtros(): FiltrosReporte {
    const { tipoDocumento, estado } = this.form.getRawValue();
    return { tipoDocumento, estado };
  }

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
    this.api.obtenerVentas(rango.start, rango.end, this.filtros()).subscribe({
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
    this.api.exportarVentas(rango.start, rango.end, this.filtros()).subscribe({
      next: (respuesta) => {
        guardarArchivoComo(
          respuesta,
          `Ventas_${rango.start}_al_${rango.end}_${marcaDeTiempo()}.csv`,
        );
        this.exportando.set(false);
        this.alertas.success(undefined, 'Puedes abrir el archivo con Excel.', 'Reporte descargado');
      },
      error: (error) => {
        this.exportando.set(false);
        this.alertas.error(undefined, mensajeDeError(error), 'No pudimos descargar el reporte');
      },
    });
  }

  /** SIRE es mensual: se exporta el mes de la fecha inicial del período elegido. */
  protected async exportarSire(): Promise<void> {
    const rango = this.form.controls.rango.value;
    if (!rango?.start || this.descargando()) {
      return;
    }
    const mes = mesDe(rango.start, this.hoy);
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Exportar para SIRE?',
        mensaje: `Se descargará el archivo de reemplazo de la propuesta del Registro de Ventas (RVIE) de ${mes.nombre}, con los comprobantes aceptados y anulados, listo para cargar en SIRE.`,
        aceptar: 'Sí, exportar',
      }))
    ) {
      return;
    }
    this.descargando.set('sire');
    this.api.exportarSire(mes.desde, mes.hasta).subscribe({
      next: (respuesta) => {
        this.descargando.set(null);
        guardarArchivo(respuesta, `sire-rvie-${mes.desde.slice(0, 7)}.txt`);
      },
      error: (error) => {
        this.descargando.set(null);
        this.alertas.error(undefined, mensajeDeError(error), 'No pudimos exportar para SIRE');
      },
    });
  }

  /** ZIP con los XML, CDR y PDF disponibles del período (hasta 12 meses). */
  protected async descargarDocumentos(): Promise<void> {
    const rango = this.form.controls.rango.value;
    if (!rango?.start || !rango.end || this.descargando()) {
      return;
    }
    if (
      !(await this.confirm.preguntar({
        titulo: '¿Descargar los documentos del período?',
        mensaje: `Se preparará un ZIP con los XML, constancias (CDR) y PDF de los comprobantes del ${fechaCorta(rango.start)} al ${fechaCorta(rango.end)}. Puede tardar si son muchos.`,
        aceptar: 'Sí, descargar',
      }))
    ) {
      return;
    }
    this.descargando.set('zip');
    this.comprobantes.descargaMasiva(rango.start, rango.end).subscribe({
      next: (respuesta) => {
        this.descargando.set(null);
        guardarArchivo(respuesta, `documentos-${rango.start}-${rango.end}.zip`);
      },
      error: (error) => {
        this.descargando.set(null);
        this.alertas.error(undefined, mensajeDeError(error), 'No pudimos preparar el ZIP');
      },
    });
  }
}

/** Primer y último día del mes de `fecha` (`yyyy-MM-dd`); el último no pasa de hoy. */
export function mesDe(
  fecha: string,
  hoy: string,
): { desde: string; hasta: string; nombre: string } {
  const [anio, mes] = fecha.split('-').map(Number);
  const ultimo = fechaIso(new Date(Date.UTC(anio, mes, 0)));
  const nombre = new Date(Date.UTC(anio, mes - 1, 1)).toLocaleDateString('es-PE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { desde: `${fecha.slice(0, 7)}-01`, hasta: ultimo > hoy ? hoy : ultimo, nombre };
}

function fechaIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}
function rangoDelMes(): Rango {
  const hoy = new Date();
  return { start: fechaIso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), end: fechaIso(hoy) };
}
