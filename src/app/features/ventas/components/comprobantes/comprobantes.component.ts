import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { Pagina, TIPO_DOCUMENTO_CORTO } from '../../../../core/models/cliente.model';
import {
  ComprobanteDetalle,
  ComprobanteResumen,
  FILTRO_ESTADOS,
  FILTRO_SITUACIONES,
  NOMBRE_TIPO_COMPROBANTE,
  etiquetasSituacion,
  vistaEstado,
} from '../../../../core/models/comprobante.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru } from '../../../../core/utils/fechas';
import { DateRangePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { ComprobanteDetalleComponent } from '../comprobante-detalle/comprobante-detalle.component';

const TAMANO = 15;

/**
 * Facturas o boletas de la empresa activa (el tipo llega por la ruta, `data.tipoDocumento`): búsqueda por
 * número o cliente, filtro por estado y fechas, semáforo de SUNAT y detalle en una ventana con descargas y
 * reenviar.
 */
@Component({
  selector: 'app-comprobantes',
  imports: [
    RouterLink,
    CurrencyPipe,
    DatePipe,
    FormsModule,
    DateRangePickerComponent,
    IconComponent,
    ModalComponent,
    ComprobanteDetalleComponent,
  ],
  templateUrl: './comprobantes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComprobantesComponent implements OnInit {
  private readonly api = inject(ComprobantesApi);
  private readonly auth = inject(AuthService);

  /** Tipo de comprobante de la lista (01 factura, 03 boleta), desde `data` de la ruta. */
  readonly tipoDocumento = input.required<string>();
  private readonly ruta = inject(ActivatedRoute);

  protected readonly estados = FILTRO_ESTADOS;
  /** En las notas no se ofrece "con nota de crédito/débito": SUNAT no admite notas sobre notas. */
  protected readonly situaciones = computed(() =>
    FILTRO_SITUACIONES.filter(
      (s) => !s.soloOriginales || ['01', '03'].includes(this.tipoDocumento()),
    ),
  );
  protected readonly esNota = computed(() => ['07', '08'].includes(this.tipoDocumento()));
  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly vistaEstado = vistaEstado;
  protected readonly etiquetasSituacion = etiquetasSituacion;
  protected readonly puedeEmitir = computed(() =>
    this.auth.tienePermiso(PERMISOS.comprobantesEmitir),
  );
  protected readonly nombrePlural = computed(
    () =>
      ({ '01': 'facturas', '03': 'boletas', '07': 'notas de crédito', '08': 'notas de débito' })[
        this.tipoDocumento()
      ] ?? 'comprobantes',
  );

  protected readonly buscar = signal('');
  protected readonly estado = signal('');
  protected readonly situacion = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly hoy = hoyPeru();
  /** Período del filtro para el selector de rango (vacío: sin filtro de fechas). */
  protected readonly periodo = computed(() => ({
    start: this.desde() || null,
    end: this.hasta() || null,
  }));
  protected readonly numeroPagina = signal(1);
  protected readonly pagina = signal<Pagina<ComprobanteResumen> | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly filtrado = computed(
    () => !!(this.buscar() || this.estado() || this.situacion() || this.desde() || this.hasta()),
  );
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

  // Detalle
  protected readonly abierto = signal(false);
  protected readonly detalle = signal<ComprobanteDetalle | null>(null);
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
                  tipoDocumento: this.tipoDocumento(),
                  estado: this.estado(),
                  desde: this.desde(),
                  hasta: this.hasta(),
                  buscar: this.buscar(),
                  situacion: this.situacion(),
                  pagina: this.numeroPagina(),
                  tamano: TAMANO,
                })
                .pipe(
                  catchError((error: unknown) => {
                    this.errorCarga.set(
                      mensajeDeError(error, 'No pudimos cargar los comprobantes.'),
                    );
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
  }

  /** El tipo llega como input de la ruta: la primera consulta se hace cuando ya está asignado. */
  ngOnInit(): void {
    // Filtros que llegan en la dirección (desde el panel o el reporte): `?estado=Rechazado`, `?buscar=F001-25`.
    const consulta = this.ruta.snapshot.queryParamMap;
    this.estado.set(consulta.get('estado') ?? '');
    this.buscar.set(consulta.get('buscar') ?? '');
    this.recargar();
  }

  protected recargar(espera = 0): void {
    this.consulta$.next(espera);
  }

  protected filtrar(campo: 'buscar' | 'estado' | 'situacion', event: Event): void {
    this[campo].set((event.target as HTMLInputElement | HTMLSelectElement).value);
    this.numeroPagina.set(1);
    this.recargar(campo === 'buscar' ? 300 : 0);
  }

  /** Rango elegido en el selector: filtra cuando tiene ambas fechas o queda vacío. */
  protected filtrarRango(valor: { start: string | null; end: string | null } | null): void {
    const desde = valor?.start ?? '';
    const hasta = valor?.end ?? '';
    if ((desde && !hasta) || (desde === this.desde() && hasta === this.hasta())) {
      return;
    }
    this.desde.set(desde);
    this.hasta.set(hasta);
    this.numeroPagina.set(1);
    this.recargar();
  }

  protected limpiar(): void {
    this.buscar.set('');
    this.estado.set('');
    this.situacion.set('');
    this.desde.set('');
    this.hasta.set('');
    this.numeroPagina.set(1);
    this.recargar();
  }

  protected irA(pagina: number): void {
    this.numeroPagina.set(Math.min(Math.max(1, pagina), this.totalPaginas()));
    this.recargar();
  }

  protected ver(comprobante: ComprobanteResumen): void {
    this.detalle.set(null);
    this.errorDetalle.set(null);
    this.cargandoDetalle.set(true);
    this.abierto.set(true);
    this.api.obtener(comprobante.idPublico).subscribe({
      next: (detalle) => {
        this.cargandoDetalle.set(false);
        this.detalle.set(detalle);
      },
      error: (error: unknown) => {
        this.cargandoDetalle.set(false);
        this.errorDetalle.set(mensajeDeError(error, 'No pudimos abrir el comprobante.'));
      },
    });
  }

  /** Tras reenviar desde el detalle: se actualiza la ventana y la fila de la lista. */
  protected alActualizar(detalle: ComprobanteDetalle): void {
    this.detalle.set(detalle);
    this.recargar();
  }

  protected tituloDetalle(): string {
    const d = this.detalle();
    return d
      ? `${NOMBRE_TIPO_COMPROBANTE[d.tipoDocumento] ?? 'Comprobante'} ${d.serieNumero}`
      : 'Comprobante';
  }

  protected simbolo(moneda: string): string {
    return moneda === 'USD' ? 'US$ ' : 'S/ ';
  }
}
