import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { Pagina } from '../../../../core/models/cliente.model';
import {
  EstadoGuiaRemision,
  FILTRO_ESTADOS_GUIA,
  GuiaRemisionDetalle,
  GuiaRemisionResumen,
  TipoGuiaRemision,
  numeroGuia,
  vistaEstadoGuia,
} from '../../../../core/models/guia-remision.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { GuiasRemisionApi } from '../../../../core/services/api/guias-remision.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { DatePickerComponent } from '../../../../shared/components/date-picker/date-picker.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { GuiaRemisionDetalleComponent } from '../guia-remision-detalle/guia-remision-detalle.component';

const TAMANO = 15;

/**
 * Guías de remisión de la empresa activa: búsqueda por serie o destinatario, filtros por tipo, estado y fechas
 * del traslado, semáforo de SUNAT y detalle en una ventana con enviar y descargas.
 */
@Component({
  selector: 'app-guias-remision',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    ModalComponent,
    DatePickerComponent,
    GuiaRemisionDetalleComponent,
  ],
  templateUrl: './guias-remision.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuiasRemisionComponent {
  private readonly api = inject(GuiasRemisionApi);
  private readonly auth = inject(AuthService);

  protected readonly estados = FILTRO_ESTADOS_GUIA;
  protected readonly vistaEstado = vistaEstadoGuia;
  protected readonly numero = numeroGuia;
  protected readonly puedeEmitir = computed(() =>
    this.auth.tienePermiso(PERMISOS.comprobantesEmitir),
  );

  protected readonly buscar = signal('');
  protected readonly tipo = signal<TipoGuiaRemision | ''>('');
  protected readonly estado = signal<EstadoGuiaRemision | ''>('');
  protected readonly desde = new FormControl<string | null>(null);
  protected readonly hasta = new FormControl<string | null>(null);
  protected readonly numeroPagina = signal(1);
  protected readonly pagina = signal<Pagina<GuiaRemisionResumen> | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly filtrado = computed(
    () => !!(this.buscar() || this.tipo() || this.estado() || this.hayFechas()),
  );
  protected readonly fechaDesde = signal<string | null>(null);
  protected readonly fechaHasta = signal<string | null>(null);
  private readonly hayFechas = computed(() => !!(this.fechaDesde() || this.fechaHasta()));
  protected readonly totalPaginas = computed(() => {
    const p = this.pagina();
    return p ? Math.max(1, Math.ceil(p.total / p.tamano)) : 1;
  });
  protected readonly rango = computed(() => {
    const p = this.pagina();
    if (!p || p.total === 0) {
      return '';
    }
    const inicio = (p.numeroPagina - 1) * p.tamano + 1;
    return `${inicio}–${inicio + p.items.length - 1} de ${p.total}`;
  });

  protected readonly abierto = signal(false);
  protected readonly detalle = signal<GuiaRemisionDetalle | null>(null);
  protected readonly cargandoDetalle = signal(false);
  protected readonly errorDetalle = signal<string | null>(null);

  private readonly consulta$ = new Subject<number>();

  constructor() {
    this.consulta$
      .pipe(
        switchMap((espera) =>
          of(null).pipe(
            debounceTime(espera),
            tap(() => this.cargando.set(true)),
            switchMap(() =>
              this.api
                .buscar({
                  tipo: this.tipo(),
                  estado: this.estado(),
                  desde: this.desde.value ?? '',
                  hasta: this.hasta.value ?? '',
                  buscar: this.buscar(),
                  pagina: this.numeroPagina(),
                  tamano: TAMANO,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.errorCarga.set(mensajeDeError(error, 'No pudimos cargar las guías.'));
                    return of(null);
                  }),
                ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((pagina) => {
        this.cargando.set(false);
        if (pagina) {
          this.errorCarga.set(null);
          this.pagina.set(pagina);
        }
      });
    for (const control of [this.desde, this.hasta]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.fechaDesde.set(this.desde.value || null);
        this.fechaHasta.set(this.hasta.value || null);
        this.numeroPagina.set(1);
        this.recargar();
      });
    }
    this.recargar();
  }

  protected recargar(espera = 0): void {
    this.consulta$.next(espera);
  }

  protected filtrar(campo: 'buscar' | 'tipo' | 'estado', event: Event): void {
    const valor = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (campo === 'buscar') {
      this.buscar.set(valor);
    } else if (campo === 'tipo') {
      this.tipo.set(valor as TipoGuiaRemision | '');
    } else {
      this.estado.set(valor as EstadoGuiaRemision | '');
    }
    this.numeroPagina.set(1);
    this.recargar(campo === 'buscar' ? 300 : 0);
  }

  protected limpiar(): void {
    this.buscar.set('');
    this.tipo.set('');
    this.estado.set('');
    this.desde.setValue(null, { emitEvent: false });
    this.hasta.setValue(null, { emitEvent: false });
    this.fechaDesde.set(null);
    this.fechaHasta.set(null);
    this.numeroPagina.set(1);
    this.recargar();
  }

  protected irA(pagina: number): void {
    this.numeroPagina.set(Math.min(Math.max(1, pagina), this.totalPaginas()));
    this.recargar();
  }

  protected ver(guia: GuiaRemisionResumen): void {
    this.detalle.set(null);
    this.errorDetalle.set(null);
    this.cargandoDetalle.set(true);
    this.abierto.set(true);
    this.api.obtener(guia.idPublico).subscribe({
      next: (detalle) => {
        this.cargandoDetalle.set(false);
        this.detalle.set(detalle);
      },
      error: (error: unknown) => {
        this.cargandoDetalle.set(false);
        this.errorDetalle.set(mensajeDeError(error, 'No pudimos abrir la guía.'));
      },
    });
  }

  protected alActualizar(detalle: GuiaRemisionDetalle): void {
    this.detalle.set(detalle);
    this.recargar();
  }

  protected tituloDetalle(): string {
    const d = this.detalle();
    return d ? `Guía de remisión ${numeroGuia(d)}` : 'Guía de remisión';
  }
}
