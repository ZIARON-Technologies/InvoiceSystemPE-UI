import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import {
  Cliente,
  ConsultaDocumento,
  TIPO_DOCUMENTO_CORTO,
} from '../../../../core/models/cliente.model';
import {
  AFECTACIONES_IGV,
  AnticipoDisponible,
  ComprobanteDetalle,
  DIAS_ATRASO_MAXIMO,
  DatosEmision,
  FormaPago,
  ItemFrecuente,
  MINIMO_RETENCION_SOLES,
  MONEDAS,
  OPERACION_DETRACCION,
  OPERACION_PERCEPCION,
  OPERACION_VENTA_INTERNA,
  REGIMENES_PERCEPCION,
  TASA_RETENCION,
  TIPOS_OPERACION_FACTURA,
  TipoComprobante,
  UltimaVentaCliente,
  esExportacion,
  mensajeResultado,
} from '../../../../core/models/comprobante.model';
import { MOTIVOS_NC_ANULACION, PERMISOS } from '../../../../core/models/permisos';
import { Producto } from '../../../../core/models/producto.model';
import { Serie, numeroCompleto } from '../../../../core/models/serie.model';
import { ClientesApi } from '../../../../core/services/api/clientes.api';
import { ComprobantesApi } from '../../../../core/services/api/comprobantes.api';
import { CatalogosApi, ItemCatalogoSunat } from '../../../../core/services/api/catalogos.api';
import { CertificadoApi } from '../../../../core/services/api/certificado.api';
import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { ProductosApi } from '../../../../core/services/api/productos.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { nuevaClaveIdempotencia } from '../../../../core/utils/claves';
import { erroresPorCampo, mensajeDeError } from '../../../../core/utils/errores-api';
import { fechaCorta, hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { errorCampo, textoONull } from '../../../../core/utils/formularios';
import { formatearNumero, leerNumero, mayorACero } from '../../../../core/utils/numeros';
import { rucValido } from '../../../../core/utils/ruc';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ComprobanteDetalleComponent } from '../comprobante-detalle/comprobante-detalle.component';

/** Afectaciones onerosas (se cobran): solo ellas admiten descuento; las gratuitas no. */
const AFECTACIONES_CON_DESCUENTO = ['10', '20', '30', '40'];

/** Importe de una fila del formulario: cantidad × precio menos el descuento (vista previa; la API calcula el final). */
function importeItem(item?: { cantidad?: string; precio?: string; descuento?: string }): number {
  const bruto = (leerNumero(item?.cantidad) ?? 0) * (leerNumero(item?.precio) ?? 0);
  return Math.max(0, bruto - (leerNumero(item?.descuento) ?? 0));
}

/**
 * Validador de la fila: el descuento (importe con IGV) es un número, menor que cantidad × precio, y no va en
 * operaciones gratuitas. Vacío o cero = sin descuento. La API aplica la misma regla.
 */
function descuentoItem(grupo: AbstractControl): ValidationErrors | null {
  const v = grupo.value as {
    cantidad?: string;
    precio?: string;
    descuento?: string;
    afectacion?: string;
  };
  const descuento = leerNumero(v.descuento);
  if (descuento === null) {
    return { descuento: 'Escribe un número.' };
  }
  if (descuento === 0) {
    return null;
  }
  if (!AFECTACIONES_CON_DESCUENTO.includes(v.afectacion ?? '')) {
    return { descuento: 'Las operaciones gratuitas no llevan descuento.' };
  }
  const importe =
    Math.round((leerNumero(v.cantidad) ?? 0) * (leerNumero(v.precio) ?? 0) * 100) / 100;
  return descuento < importe ? null : { descuento: 'Debe ser menor que el importe del ítem.' };
}

/** Tasa del IGV para la vista previa del total. El total definitivo lo calcula la API. */
const TASA_IGV = 0.18;

/** Tipos de documento del cliente en una boleta (la factura exige RUC). */
const DOCUMENTOS_BOLETA = [
  { codigo: '1', nombre: 'DNI' },
  { codigo: '6', nombre: 'RUC' },
  { codigo: '4', nombre: 'Carné de extranjería' },
  { codigo: '7', nombre: 'Pasaporte' },
];

/** Documentos del cliente del exterior en una factura de exportación (no RUC ni DNI). */
const DOCUMENTOS_EXPORTACION = [
  { codigo: '7', nombre: 'Pasaporte' },
  { codigo: '4', nombre: 'Carné de extranjería' },
  { codigo: '0', nombre: 'Doc. del exterior' },
];

/** Afectación de los ítems en una exportación. */
const AFECTACION_EXPORTACION = [{ codigo: '40', nombre: 'Exportación' }] as const;

/** Cuenta de detracciones: números y guiones (la misma regla que la API). */
const CUENTA_DETRACCIONES = /^\d[\d-]{4,29}$/;

/** Formato del documento del cliente (las mismas reglas que la API). `null` si es correcto. */
export function errorDocumento(tipo: string, numero: string): string | null {
  const n = numero.replace(/\s/g, '').toUpperCase();
  if (!n) {
    return tipo === '6' ? 'Escribe el RUC del cliente.' : 'Escribe el número de documento.';
  }
  switch (tipo) {
    case '6':
      return rucValido(n) ? null : 'El RUC debe tener 11 dígitos válidos.';
    case '1':
      return /^\d{8}$/.test(n) ? null : 'El DNI debe tener 8 dígitos.';
    default:
      return /^[A-Z0-9]{1,12}$/.test(n) ? null : 'Escribe hasta 12 letras o números.';
  }
}

/** Texto que explica de dónde salieron los datos del cliente. */
const ORIGEN: Record<ConsultaDocumento['origen'], string> = {
  Cliente: 'Cliente registrado',
  Sunat: 'Datos de SUNAT',
  Reniec: 'Datos de RENIEC',
};

/** Estado de la búsqueda del documento del cliente. */
type EstadoConsulta =
  | { tipo: 'nada' }
  | { tipo: 'buscando' }
  | { tipo: 'encontrado'; origen: string; aviso: string | null }
  | { tipo: 'no-encontrado'; mensaje: string };

/**
 * Emitir factura o boleta, pensado para escribir rápido con el teclado:
 * - Al abrir, el cursor está en la descripción del primer ítem (boleta) o en el RUC del cliente (factura).
 *   La boleta empieza sin cliente ("Identificar al cliente" desmarcado).
 * - Enter pasa al siguiente campo (como Tab). En el documento del cliente, además lo busca.
 * - En el precio del último ítem, Enter agrega otro ítem (cantidad y precio en 0.00). En la descripción de esa
 *   fila nueva todavía vacía, Enter salta al botón Emitir. Ctrl+Enter emite.
 * - Cantidad y precio se escriben libres ("20", "20,5") y al salir del campo quedan con dos decimales.
 * - Una fila sin descripción, con cantidad y precio en cero, no se envía.
 * - Fecha de emisión: hoy por defecto; se puede elegir hasta {@link DIAS_ATRASO_MAXIMO} días atrás (plazo de SUNAT).
 * - Factura: forma de pago al contado o al crédito; al crédito, con sus cuotas (monto y fecha de vencimiento).
 * - El documento del cliente se busca al pulsar Enter o al salir del campo: primero en tus clientes y luego en
 *   SUNAT o RENIEC. Un cliente nuevo queda registrado al emitir.
 * Cada intento lleva una clave de idempotencia: si se corta la conexión y se vuelve a pulsar, no se emite dos veces.
 */
@Component({
  selector: 'app-emitir',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    CurrencyPipe,
    DecimalPipe,
    DatePickerComponent,
    IconComponent,
    ComprobanteDetalleComponent,
  ],
  templateUrl: './emitir.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmitirComponent {
  private readonly api = inject(ComprobantesApi);
  private readonly catalogosApi = inject(CatalogosApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly clientesApi = inject(ClientesApi);
  private readonly productosApi = inject(ProductosApi);
  private readonly certificadoApi = inject(CertificadoApi);
  private readonly empresasApi = inject(EmpresasApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly cambios = inject(ChangeDetectorRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formulario = viewChild<ElementRef<HTMLFormElement>>('formulario');
  private readonly botonEmitirOtro = viewChild<ElementRef<HTMLButtonElement>>('emitirOtro');

  protected readonly afectaciones = AFECTACIONES_IGV;
  protected readonly monedas = MONEDAS;
  protected readonly documentosBoleta = DOCUMENTOS_BOLETA;
  protected readonly tipoCorto = TIPO_DOCUMENTO_CORTO;
  protected readonly puedeCrearSeries = computed(() =>
    this.auth.tienePermiso(PERMISOS.empresaEditar),
  );

  protected readonly tipo = signal<TipoComprobante>('03');
  protected readonly series = signal<Serie[]>([]);
  /** La empresa aún no tiene certificado digital: se puede registrar el comprobante, pero no enviarlo a SUNAT. */
  protected readonly sinCertificado = signal(false);
  /** Última venta al cliente identificado, para repetir sus ítems (null si no hay o aún no se buscó). */
  protected readonly ultimaVenta = signal<UltimaVentaCliente | null>(null);
  /** Lo que más se vende en la moneda elegida, para agregarlo con un clic. */
  protected readonly frecuentes = signal<ItemFrecuente[]>([]);
  private documentoUltimaVenta = '';
  protected readonly fechaCorta = fechaCorta;

  /** Productos activos para completar rápidamente una línea; siempre se puede escribir una línea libre. */
  protected readonly productos = signal<Producto[]>([]);
  /** Serie elegida en el formulario (como signal, para calcular el número de referencia). */
  private readonly serieElegida = signal('');
  /** Empresa para la que se emite: se muestra arriba del formulario para no equivocarse. */
  protected readonly empresa = this.auth.empresa;
  protected readonly cargandoSeries = signal(true);
  /**
   * Siguiente número de la serie elegida, solo como referencia: el número final lo asigna la API al emitir
   * (si otra persona emite antes con la misma serie, a este comprobante le toca el siguiente).
   */
  protected readonly numeroReferencial = computed(() => {
    const serie = this.series().find(
      (s) => s.tipoDocumento === this.tipo() && s.codigo === this.serieElegida(),
    );
    // Solo el correlativo (00000122): la serie ya se ve en su propio campo.
    return serie ? numeroCompleto(serie.codigo, serie.siguienteNumero).split('-')[1] : 'Automático';
  });
  /**
   * Series activas del tipo que se emite. En una nota, solo las que empiezan con la letra del comprobante que
   * modifica (F para facturas, B para boletas), como exige SUNAT.
   */
  protected readonly seriesDelTipo = computed(() => {
    const letra = this.origenNota()?.serieNumero.charAt(0).toUpperCase();
    return this.series().filter(
      (s) =>
        s.tipoDocumento === this.tipo() &&
        s.activo &&
        (!letra || s.codigo.toUpperCase().startsWith(letra)),
    );
  });

  /** Para el aviso de "sin series": qué serie falta, dicho en palabras. */
  protected readonly nombreSeriesFaltantes = computed(() => {
    const tipo = this.tipo();
    if (tipo === '07' || tipo === '08') {
      const nota = tipo === '07' ? 'notas de crédito' : 'notas de débito';
      const deBoleta = this.origenNota()?.serieNumero.toUpperCase().startsWith('B');
      return deBoleta
        ? `${nota} de boletas (una serie que empiece con B, por ejemplo ${tipo === '07' ? 'BC01' : 'BD01'})`
        : `${nota} de facturas (una serie que empiece con F, por ejemplo ${tipo === '07' ? 'FC01' : 'FD01'})`;
    }
    return tipo === '01' ? 'facturas electrónicas' : 'boletas electrónicas';
  });

  /** Rango permitido para la fecha de emisión (hoy y hasta {@link DIAS_ATRASO_MAXIMO} días atrás). */
  protected readonly hoy = hoyPeru();
  protected readonly fechaMinima = sumarDias(this.hoy, -DIAS_ATRASO_MAXIMO);
  /** Mensajes del selector de la fecha de emisión (fecha escrita fuera del rango permitido). */
  protected readonly mensajesFecha = {
    dateMin: `Hasta ${DIAS_ATRASO_MAXIMO} días atrás (desde el {limit}).`,
    dateMax: 'No puede ser posterior a hoy.',
  };
  protected readonly diasAtraso = DIAS_ATRASO_MAXIMO;

  protected readonly form = this.fb.nonNullable.group({
    serie: ['', Validators.required],
    moneda: ['PEN'],
    fechaEmision: [this.hoy],
    formaPago: ['Contado' as FormaPago],
    cuotas: this.fb.array<ReturnType<EmitirComponent['nuevaCuota']>>([]),
    conCliente: [false],
    clienteTipo: ['1'],
    clienteNumero: [''],
    clienteNombre: ['', Validators.maxLength(200)],
    clienteDireccion: ['', Validators.maxLength(250)],
    items: this.fb.array([this.nuevoItem()]),
    motivoNota: ['', Validators.maxLength(500)],
    motivoNotaCodigo: [''],
    // Operaciones de la factura: exportación, detracción, percepción, retención y anticipos.
    tipoOperacion: [OPERACION_VENTA_INTERNA],
    tipoCambio: [''],
    detraccionCodigo: [''],
    detraccionPorcentaje: [''],
    detraccionCuenta: [''],
    detraccionMedioPago: ['001'],
    percepcionCodigo: ['51'],
    retencionIgv: [false],
    esAnticipo: [false],
    anticipos: this.fb.nonNullable.control<string[]>([]),
  });
  protected get items(): FormArray {
    return this.form.controls.items;
  }
  protected get cuotas() {
    return this.form.controls.cuotas;
  }

  // Cliente: búsqueda por documento y sugerencias por nombre.
  protected readonly consulta = signal<EstadoConsulta>({ tipo: 'nada' });
  protected readonly sugerencias = signal<Cliente[]>([]);
  private readonly busquedaNombre$ = new Subject<string>();
  private ultimaConsulta = '';

  protected readonly enviado = signal(false);
  protected readonly emitiendo = signal(false);
  protected readonly errores = signal<string[]>([]);
  protected readonly resultado = signal<ComprobanteDetalle | null>(null);
  protected readonly origenNota = signal<ComprobanteDetalle | null>(null);
  protected readonly motivosNota = signal<ItemCatalogoSunat[]>([]);
  private clave = nuevaClaveIdempotencia();
  /** La ventana de confirmación está abierta (evita abrir otra con un segundo Ctrl+Enter). */
  private confirmando = false;

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Vista previa de los totales (precio con IGV): base, IGV y total. */
  protected readonly totales = computed(() => {
    let total = 0;
    let gravado = 0;
    for (const item of this.valores().items ?? []) {
      const linea = importeItem(item);
      total += linea;
      if (item?.afectacion === '10') {
        gravado += linea;
      }
    }
    const igv = gravado - gravado / (1 + TASA_IGV);
    const descuentos = (this.valores().items ?? []).reduce(
      (suma, item) => suma + (leerNumero(item?.descuento) ?? 0),
      0,
    );
    return { total, igv, base: total - igv, descuentos };
  });
  protected readonly simbolo = computed(() => (this.valores().moneda === 'USD' ? 'US$ ' : 'S/ '));
  protected readonly alCredito = computed(() => this.valores().formaPago === 'Credito');

  // ---- Operaciones de la factura ----------------------------------------------------------------
  protected readonly tiposOperacion = TIPOS_OPERACION_FACTURA;
  protected readonly regimenesPercepcion = REGIMENES_PERCEPCION;
  protected readonly tasaRetencion = TASA_RETENCION;
  protected readonly bienesDetraccion = signal<ItemCatalogoSunat[]>([]);
  protected readonly mediosPago = signal<ItemCatalogoSunat[]>([]);
  /** Anticipos del cliente que se pueden descontar (null: todavía no se buscaron). */
  protected readonly anticiposDisponibles = signal<AnticipoDisponible[] | null>(null);
  protected readonly buscandoAnticipos = signal(false);
  private operacionAnterior = OPERACION_VENTA_INTERNA;
  private cuentaEmpresa: string | null = null;

  protected readonly operacion = computed(() =>
    this.esFactura()
      ? (this.valores().tipoOperacion ?? OPERACION_VENTA_INTERNA)
      : OPERACION_VENTA_INTERNA,
  );
  protected readonly exportacion = computed(() => esExportacion(this.operacion()));
  protected readonly conDetraccion = computed(() => this.operacion() === OPERACION_DETRACCION);
  protected readonly conPercepcion = computed(() => this.operacion() === OPERACION_PERCEPCION);
  protected readonly conRetencion = computed(
    () => this.operacion() === OPERACION_VENTA_INTERNA && !!this.valores().retencionIgv,
  );
  protected readonly esAnticipo = computed(() => this.esFactura() && !!this.valores().esAnticipo);
  protected readonly enSoles = computed(() => (this.valores().moneda ?? 'PEN') === 'PEN');
  protected readonly afectacionesItem = computed(() =>
    this.exportacion() ? AFECTACION_EXPORTACION : AFECTACIONES_IGV,
  );
  /** Anticipos elegidos para descontar. */
  protected readonly anticiposElegidos = computed(() => {
    const ids = this.esFactura() && !this.esAnticipo() ? (this.valores().anticipos ?? []) : [];
    return (this.anticiposDisponibles() ?? []).filter((a) => ids.includes(a.idPublico));
  });
  /** Importe a pagar: el total menos los anticipos descontados. */
  protected readonly totalAPagar = computed(() =>
    Math.max(0, this.totales().total - this.anticiposElegidos().reduce((s, a) => s + a.total, 0)),
  );
  /** IGV de la factura: con anticipos se calcula sobre la base que queda (se descuenta el IGV del anticipo). */
  protected readonly igvAPagar = computed(() =>
    Math.max(
      0,
      this.totales().igv -
        this.anticiposElegidos().reduce((s, a) => s + (a.total - a.valorVenta), 0),
    ),
  );
  /** Tipo de cambio escrito (null si falta o no aplica). */
  private readonly tipoCambio = computed(() =>
    this.enSoles() ? 1 : leerNumero(this.valores().tipoCambio ?? ''),
  );
  /** Vista previa de la detracción en soles (redondeada sin decimales, como se deposita). */
  protected readonly montoDetraccion = computed(() => {
    const porcentaje = leerNumero(this.valores().detraccionPorcentaje ?? '');
    const cambio = this.tipoCambio();
    if (!this.conDetraccion() || porcentaje === null || cambio === null) {
      return null;
    }
    return Math.round((this.totalAPagar() * cambio * porcentaje) / 100);
  });
  /** Vista previa de la percepción en soles. */
  protected readonly montoPercepcion = computed(() => {
    const tasa = REGIMENES_PERCEPCION.find(
      (r) => r.codigo === this.valores().percepcionCodigo,
    )?.tasa;
    const cambio = this.tipoCambio();
    if (!this.conPercepcion() || tasa === undefined || cambio === null) {
      return null;
    }
    return Math.round(this.totalAPagar() * cambio * tasa) / 100;
  });
  /** Vista previa de la retención (en la moneda de la factura). */
  protected readonly montoRetencion = computed(() =>
    this.conRetencion() ? Math.round(this.totalAPagar() * TASA_RETENCION) / 100 : 0,
  );
  /** Lo que el cliente paga al crédito: total menos anticipos, detracción y retención. */
  protected readonly netoPendiente = computed(() => {
    const cambio = this.tipoCambio();
    const detraccion =
      this.montoDetraccion() !== null && cambio ? this.montoDetraccion()! / cambio : 0;
    return Math.max(0, this.totalAPagar() - detraccion - this.montoRetencion());
  });
  /** Suma de las cuotas, para compararla con el total. */
  protected readonly sumaCuotas = computed(() =>
    (this.valores().cuotas ?? []).reduce((suma, c) => suma + (leerNumero(c?.monto) ?? 0), 0),
  );

  constructor() {
    // Solo quien administra la empresa puede consultar el certificado (y configurarlo).
    if (this.puedeCrearSeries()) {
      this.certificadoApi.obtener().subscribe({
        next: (c) => this.sinCertificado.set(!c?.configurada),
      });
    }
    this.productosApi
      .buscar({ buscar: '', incluirInactivos: false, pagina: 1, tamano: 100 })
      .subscribe({
        next: (pagina) => this.productos.set(pagina.items),
        error: () => this.productos.set([]),
      });
    // El aviso general se quita en cuanto el usuario corrige algo.
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.errores().length > 0 && !this.emitiendo() && this.errores.set([]));

    // Si cambia el tipo o el número del documento, la búsqueda anterior ya no vale.
    this.form.controls.clienteNumero.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.consulta().tipo !== 'buscando') {
        this.consulta.set({ tipo: 'nada' });
      }
      this.ultimaVenta.set(null);
      this.documentoUltimaVenta = '';
    });

    // Los ítems frecuentes dependen de la moneda (sus precios están en ella).
    this.cargarFrecuentes(this.form.controls.moneda.value);
    this.form.controls.moneda.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((moneda) => this.cargarFrecuentes(moneda));

    // Los anticipos son del cliente y la moneda: si cambian, hay que volver a buscarlos.
    for (const control of [this.form.controls.clienteNumero, this.form.controls.moneda]) {
      control.valueChanges.pipe(distinctUntilChanged(), takeUntilDestroyed()).subscribe(() => {
        if (this.anticiposDisponibles() !== null) {
          this.anticiposDisponibles.set(null);
          this.form.controls.anticipos.setValue([]);
        }
      });
    }

    this.cargarSeries();
    const origen = this.route.snapshot.queryParamMap.get('origen');
    const tipoNota = this.route.snapshot.queryParamMap.get('tipo');
    const esNota = !!origen && (tipoNota === '07' || tipoNota === '08');
    // Facturas y boletas, y notas, tienen permisos distintos: sin el que corresponde no se abre el formulario.
    if (!this.auth.tienePermiso(esNota ? PERMISOS.notasEmitir : PERMISOS.comprobantesEmitir)) {
      this.toast.mostrar(
        esNota
          ? 'Tu perfil no puede emitir notas de crédito ni de débito.'
          : 'Tu perfil solo emite notas: ábrelas desde el detalle de una factura o boleta.',
        'err',
      );
      void this.router.navigate(['/ventas/comprobantes/facturas']);
      return;
    }
    if (esNota) {
      this.api.obtener(origen).subscribe({
        next: (c) => this.cargarNota(c, tipoNota as TipoComprobante),
        error: () => this.toast.mostrar('No pudimos cargar el comprobante origen.', 'err'),
      });
    }
    // Al cambiar de serie se vuelve a consultar su siguiente número (pudo emitirse otro mientras tanto).
    this.form.controls.serie.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((serie) => {
        this.serieElegida.set(serie);
        this.cargarSeries();
      });

    this.busquedaNombre$
      .pipe(
        debounceTime(250),
        switchMap((texto) =>
          texto.trim().length < 3
            ? of([])
            : this.clientesApi
                .buscar({ buscar: texto, incluirInactivos: false, pagina: 1, tamano: 6 })
                .pipe(
                  map((pagina) => pagina.items),
                  catchError(() => of([])),
                ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((clientes) => this.sugerencias.set(clientes));

    // Con una sola cuota que no se tocó a mano, su monto sigue al total (al crédito sin repartir).
    this.form.controls.items.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => queueMicrotask(() => this.sincronizarCuotaUnica()));

    // Al marcar "Identificar al cliente", el cursor va al documento.
    this.form.controls.conCliente.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((con) => con && this.enfocar('emitir-cli-num'));

    // Listo para escribir: la boleta empieza por lo que se vende.
    afterNextRender(() => this.enfocar('item-desc-0'));
  }

  /** Carga las series (y el siguiente número de cada una, que se muestra como referencia). */
  private cargarSeries(): void {
    this.seriesApi.listar().subscribe({
      next: (series) => {
        this.series.set(series);
        this.cargandoSeries.set(false);
        this.elegirSerie();
      },
      error: (error: unknown) => {
        this.cargandoSeries.set(false);
        this.errores.set([mensajeDeError(error, 'No pudimos cargar tus series.')]);
      },
    });
  }

  protected cambiarTipo(tipo: TipoComprobante): void {
    if (this.tipo() === tipo) {
      return;
    }
    this.tipo.set(tipo);
    this.elegirSerie();
    // La factura siempre lleva cliente con RUC.
    if (tipo === '01') {
      if (this.form.controls.clienteTipo.value !== '6') {
        this.form.patchValue({
          clienteTipo: '6',
          clienteNumero: '',
          clienteNombre: '',
          clienteDireccion: '',
        });
      }
      this.form.controls.conCliente.setValue(true, { emitEvent: false });
    } else {
      // Las operaciones de la factura (exportación, detracción…) no pasan a la boleta.
      if (this.form.controls.tipoOperacion.value !== OPERACION_VENTA_INTERNA) {
        this.form.controls.tipoOperacion.setValue(OPERACION_VENTA_INTERNA);
        this.alCambiarOperacion();
      }
      // La boleta empieza sin cliente y, si se identifica, con DNI: el cliente de la factura
      // (con RUC) no pasa a la boleta. Si el usuario escribe un RUC, se detecta solo.
      const c = this.form.controls;
      c.conCliente.reset(false, { emitEvent: false });
      c.clienteTipo.reset('1', { emitEvent: false });
      c.clienteNumero.reset('', { emitEvent: false });
      c.clienteNombre.reset('', { emitEvent: false });
      c.clienteDireccion.reset('', { emitEvent: false });
      this.ultimaConsulta = '';
      if (this.form.controls.formaPago.value === 'Credito') {
        // La boleta siempre es al contado.
        this.cambiarFormaPago('Contado');
      }
    }
    this.errores.set([]);
    this.enfocar(tipo === '01' ? 'emitir-cli-num' : 'item-desc-0');
  }

  protected esFactura(): boolean {
    return this.tipo() === '01';
  }

  protected esNota(): boolean {
    return this.tipo() === '07' || this.tipo() === '08';
  }

  protected conCliente(): boolean {
    return this.esFactura() || this.form.controls.conCliente.value;
  }

  /** Con RUC (factura, o boleta a una empresa) se pide la razón social; con DNI u otro documento, el nombre. */
  protected esRuc(): boolean {
    return this.tipoDocumentoCliente() === '6';
  }

  protected tipoDocumentoCliente(): string {
    return this.esFactura() && !this.exportacion() ? '6' : this.form.controls.clienteTipo.value;
  }

  /** Documentos que se pueden elegir para el cliente (boleta, o factura de exportación). */
  protected documentosCliente() {
    return this.exportacion() ? DOCUMENTOS_EXPORTACION : DOCUMENTOS_BOLETA;
  }

  // ---- Operaciones de la factura ----------------------------------------------------------------

  /**
   * Al cambiar el tipo de operación se ajusta lo que depende de él: en una exportación los ítems van como
   * "Exportación" y el cliente es del exterior; con percepción, la factura es al contado; con detracción se
   * cargan los catálogos y se propone la cuenta de la empresa.
   */
  protected alCambiarOperacion(): void {
    const actual = this.form.controls.tipoOperacion.value;
    const antes = this.operacionAnterior;
    this.operacionAnterior = actual;
    const c = this.form.controls;
    if (esExportacion(actual) !== esExportacion(antes)) {
      const exporta = esExportacion(actual);
      for (const item of this.items.controls) {
        const afectacion = item.get('afectacion');
        if (exporta || afectacion?.value === '40') {
          afectacion?.setValue(exporta ? '40' : '10');
        }
      }
      c.clienteTipo.setValue(exporta ? '7' : '6');
      c.clienteNumero.setValue('');
      c.clienteNombre.setValue('');
      c.clienteDireccion.setValue('');
      this.ultimaConsulta = '';
      this.consulta.set({ tipo: 'nada' });
    }
    if (actual !== OPERACION_VENTA_INTERNA) {
      c.retencionIgv.setValue(false);
    }
    if (actual === OPERACION_PERCEPCION && c.formaPago.value === 'Credito') {
      this.cambiarFormaPago('Contado');
    }
    if (actual === OPERACION_DETRACCION) {
      this.prepararDetraccion();
    }
  }

  private prepararDetraccion(): void {
    if (this.bienesDetraccion().length === 0) {
      this.catalogosApi
        .obtener('54')
        .subscribe({ next: (c) => this.bienesDetraccion.set(c.items) });
      this.catalogosApi.obtener('59').subscribe({ next: (c) => this.mediosPago.set(c.items) });
    }
    if (this.cuentaEmpresa === null) {
      this.empresasApi.obtenerActual().subscribe({
        next: (e) => {
          this.cuentaEmpresa = e.cuentaDetracciones ?? '';
          if (!this.form.controls.detraccionCuenta.value) {
            this.form.controls.detraccionCuenta.setValue(this.cuentaEmpresa);
          }
        },
      });
    } else if (!this.form.controls.detraccionCuenta.value) {
      this.form.controls.detraccionCuenta.setValue(this.cuentaEmpresa);
    }
  }

  /** Busca las facturas de anticipo del cliente (misma moneda) que todavía no se descontaron. */
  protected buscarAnticipos(): void {
    const ruc = this.form.controls.clienteNumero.value.replace(/\s/g, '');
    if (!rucValido(ruc)) {
      this.form.controls.clienteNumero.markAsDirty();
      this.toast.mostrar('Primero escribe el RUC del cliente.', 'info');
      return;
    }
    this.buscandoAnticipos.set(true);
    this.api.anticiposDisponibles(ruc, this.form.controls.moneda.value).subscribe({
      next: (lista) => {
        this.buscandoAnticipos.set(false);
        this.anticiposDisponibles.set(lista);
        this.form.controls.anticipos.setValue([]);
      },
      error: (error: unknown) => {
        this.buscandoAnticipos.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos buscar los anticipos.'), 'err');
      },
    });
  }

  protected anticipoElegido(idPublico: string): boolean {
    return this.form.controls.anticipos.value.includes(idPublico);
  }

  protected alternarAnticipo(idPublico: string): void {
    const actuales = this.form.controls.anticipos.value;
    this.form.controls.anticipos.setValue(
      actuales.includes(idPublico)
        ? actuales.filter((id) => id !== idPublico)
        : [...actuales, idPublico],
    );
    queueMicrotask(() => this.sincronizarCuotaUnica());
  }

  /** Error de un dato de las operaciones de la factura (al intentar emitir o después de cambiarlo). */
  protected errorOperacion(
    campo:
      | 'tipoCambio'
      | 'detraccionCodigo'
      | 'detraccionPorcentaje'
      | 'detraccionCuenta'
      | 'retencionIgv',
  ): string | null {
    const control = this.form.controls[campo];
    if (!this.esFactura() || !(this.enviado() || control.dirty)) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    const valor = String(control.value ?? '').trim();
    switch (campo) {
      case 'tipoCambio': {
        if (this.enSoles()) {
          return null;
        }
        const cambio = leerNumero(valor);
        if (valor && (cambio === null || cambio <= 0 || cambio > 99.999)) {
          return 'Escribe un tipo de cambio mayor a cero (hasta 3 decimales).';
        }
        const requerido = this.conDetraccion() || this.conPercepcion() || this.conRetencion();
        return requerido && !valor
          ? 'Indica el tipo de cambio: la detracción, la percepción y la retención se calculan en soles.'
          : null;
      }
      case 'detraccionCodigo':
        return this.conDetraccion() && !valor
          ? 'Elige el bien o servicio sujeto a detracción.'
          : null;
      case 'detraccionPorcentaje': {
        const porcentaje = leerNumero(valor);
        return this.conDetraccion() && (porcentaje === null || porcentaje <= 0 || porcentaje > 100)
          ? 'Indica el porcentaje de la detracción (por ejemplo, 12).'
          : null;
      }
      case 'detraccionCuenta':
        return this.conDetraccion() && !CUENTA_DETRACCIONES.test(valor)
          ? 'Indica tu cuenta de detracciones del Banco de la Nación (solo números y guiones).'
          : null;
      case 'retencionIgv': {
        const cambio = this.tipoCambio();
        return this.conRetencion() &&
          cambio !== null &&
          this.totalAPagar() * cambio <= MINIMO_RETENCION_SOLES
          ? `La retención solo se aplica a operaciones de más de S/ ${MINIMO_RETENCION_SOLES}.`
          : null;
      }
    }
  }

  private hayErrorOperacion(): boolean {
    return (
      [
        'tipoCambio',
        'detraccionCodigo',
        'detraccionPorcentaje',
        'detraccionCuenta',
        'retencionIgv',
      ] as const
    ).some((campo) => this.errorOperacion(campo) !== null);
  }

  // ---- Teclado --------------------------------------------------------------------------------

  /**
   * Enter pasa al siguiente campo; en el precio del último ítem agrega otro. Ctrl+Enter emite.
   * En botones y casillas, Enter conserva su comportamiento normal.
   */
  protected alPulsarEnter(event: Event): void {
    const teclado = event as KeyboardEvent;
    const campo = teclado.target as HTMLElement;
    if (teclado.ctrlKey || teclado.metaKey) {
      teclado.preventDefault();
      void this.emitir();
      return;
    }
    if (
      !(campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) ||
      (campo as HTMLInputElement).type === 'checkbox'
    ) {
      return;
    }
    teclado.preventDefault();
    if (campo.id === 'emitir-cli-num') {
      this.consultarDocumento();
    }
    const ultimo = this.items.length - 1;
    if (campo.id === `item-precio-${ultimo}` && this.itemConDatos(ultimo)) {
      this.formatear(ultimo, 'precio');
      this.agregarItem();
      return;
    }
    // Fila nueva que quedó vacía: Enter en su descripción va directo a "Emitir" (la fila no se envía).
    if (campo.id === `item-desc-${ultimo}` && ultimo > 0 && !this.itemConDatos(ultimo)) {
      this.formulario()?.nativeElement.querySelector<HTMLElement>('button[type=submit]')?.focus();
      return;
    }
    this.enfocarSiguiente(campo);
  }

  /**
   * Al entrar a cantidad o precio (con Enter, Tab o clic) se selecciona todo el número: lo que se escriba lo
   * reemplaza, sin usar Suprimir ni Retroceso. Se espera un instante porque, con el clic, el navegador pone el
   * cursor después del foco y quitaría la selección.
   */
  protected seleccionar(event: Event): void {
    const campo = event.target as HTMLInputElement;
    const valor = campo.value;
    campo.select();
    setTimeout(() => {
      // Solo si el clic quitó la selección y todavía no se escribió nada.
      if (document.activeElement === campo && campo.value === valor) {
        campo.select();
      }
    });
  }

  /**
   * Al salir de cantidad, precio o descuento, el número queda con dos decimales ("20" → "20.00"). Un descuento en
   * cero queda vacío (sin descuento).
   */
  protected formatear(indice: number, campo: 'cantidad' | 'precio' | 'descuento'): void {
    const control = this.items.at(indice)?.get(campo);
    const numero = control ? leerNumero(control.value) : null;
    if (control && numero !== null) {
      control.setValue(campo === 'descuento' && numero === 0 ? '' : formatearNumero(control.value));
    }
  }

  private enfocar(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus());
  }

  private enfocarSiguiente(actual: HTMLElement): void {
    const campos = Array.from(
      this.formulario()?.nativeElement.querySelectorAll<HTMLElement>(
        'input:not([type=checkbox]), select, button[type=submit]',
      ) ?? [],
    ).filter((c) => !(c as HTMLInputElement).disabled && c.offsetParent !== null);
    const siguiente = campos[campos.indexOf(actual) + 1];
    siguiente?.focus();
  }

  // ---- Ítems ----------------------------------------------------------------------------------

  protected agregarItem(): void {
    this.items.push(this.nuevoItem(this.exportacion() ? '40' : '10'));
    const indice = this.items.length - 1;
    // La fila se pinta ya y recibe el foco en el acto: lo que se escriba enseguida va a su descripción.
    this.cambios.detectChanges();
    document.getElementById(`item-desc-${indice}`)?.focus();
  }

  protected quitarItem(indice: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(indice);
    }
  }

  /**
   * Si la descripción escrita (o elegida de la lista) coincide con un producto guardado, por nombre o por código, copia
   * sus datos comerciales; el usuario aún puede ajustarlos para esta venta. Sin coincidencia queda como línea libre.
   */
  protected completarProducto(indice: number): void {
    const item = this.items.at(indice);
    const texto = String(item.get('descripcion')?.value ?? '')
      .trim()
      .toLowerCase();
    if (!texto) return;
    const producto = this.productos().find(
      (p) => p.descripcion.toLowerCase() === texto || p.codigo.toLowerCase() === texto,
    );
    if (!producto) return;
    item.patchValue({
      descripcion: producto.descripcion,
      precio: formatearNumero(producto.precioUnitario),
      afectacion: producto.tipoAfectacionIgv,
    });
  }

  /** Lo que se cobra por la línea: cantidad × precio menos el descuento. */
  protected totalLinea(indice: number): number {
    return importeItem(this.items.at(indice).getRawValue());
  }

  /** Error del descuento del ítem (validación del grupo o de la API), con las mismas reglas que los demás campos. */
  protected errorDescuento(indice: number): string | null {
    const grupo = this.items.at(indice);
    const control = grupo.get('descuento')!;
    if (!this.enviado() && !control.dirty) {
      return null;
    }
    return (
      (control.errors?.['api'] as string | undefined) ??
      (grupo.errors?.['descuento'] as string | undefined) ??
      null
    );
  }

  /** Una fila tiene datos si tiene descripción o una cantidad o un precio distintos de cero. */
  private itemConDatos(indice: number): boolean {
    const v = this.items.at(indice).getRawValue() as {
      descripcion: string;
      cantidad: string;
      precio: string;
    };
    return (
      v.descripcion.trim() !== '' || leerNumero(v.cantidad) !== 0 || leerNumero(v.precio) !== 0
    );
  }

  // ---- Forma de pago y cuotas (factura) ---------------------------------------------------------

  /** Al pasar a crédito se propone una cuota por el total, a 30 días de la emisión. */
  protected cambiarFormaPago(forma: FormaPago): void {
    this.form.controls.formaPago.setValue(forma);
    this.cuotas.clear();
    if (forma === 'Credito') {
      this.agregarCuota();
    }
  }

  /** Nueva cuota por lo que falta cubrir del total, 30 días después de la anterior (o de la emisión). */
  protected agregarCuota(): void {
    const ultima = this.cuotas.at(this.cuotas.length - 1)?.getRawValue();
    const restante = Math.max(0, this.netoPendiente() - this.sumaCuotas());
    const desde = ultima?.fechaVencimiento || this.form.controls.fechaEmision.value || this.hoy;
    this.cuotas.push(this.nuevaCuota(restante, sumarDias(desde, 30)));
  }

  private sincronizarCuotaUnica(): void {
    const unica = this.cuotas.length === 1 ? this.cuotas.at(0).controls.monto : null;
    if (unica && !unica.dirty) {
      unica.setValue(formatearNumero(Math.round(this.netoPendiente() * 100) / 100));
    }
  }

  protected quitarCuota(indice: number): void {
    this.cuotas.removeAt(indice);
  }

  protected formatearCuota(indice: number): void {
    const control = this.cuotas.at(indice)?.controls.monto;
    if (control && leerNumero(control.value) !== null) {
      control.setValue(formatearNumero(control.value));
    }
  }

  /** Error del monto o la fecha de una cuota (al intentar emitir o después de cambiarla). */
  protected errorCuota(indice: number, campo: 'monto' | 'fechaVencimiento'): string | null {
    const control = this.cuotas.at(indice).controls[campo];
    if (!this.enviado() && !control.dirty) {
      return null;
    }
    if (campo === 'monto') {
      return errorCampo(control, true, { numero: 'Escribe un número.', min: 'Escribe el monto.' });
    }
    const fecha = control.value;
    if (!fecha) {
      return 'Elige la fecha.';
    }
    return fecha <= this.form.controls.fechaEmision.value
      ? 'Debe ser posterior a la fecha de emisión.'
      : null;
  }

  /** Problema con las cuotas en conjunto (ninguna, o suman más que el total). */
  protected errorCuotas(): string | null {
    if (!this.esFactura() || !this.alCredito() || !this.enviado()) {
      return null;
    }
    if (this.cuotas.length === 0) {
      return 'Agrega al menos una cuota.';
    }
    const total = Math.round(this.netoPendiente() * 100);
    return Math.round(this.sumaCuotas() * 100) > total
      ? this.netoPendiente() < this.totales().total
        ? 'Las cuotas suman más que el monto neto pendiente de pago.'
        : 'Las cuotas suman más que el total de la factura.'
      : null;
  }

  protected errorFecha(): string | null {
    const control = this.form.controls.fechaEmision;
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    if (this.errorDelSelector(control)) {
      return null; // el selector ya muestra su mensaje (fecha incompleta o fuera del rango)
    }
    const fecha = control.value;
    if (!fecha) {
      return 'Elige la fecha de emisión.';
    }
    if (fecha > this.hoy) {
      return 'No puede ser posterior a hoy.';
    }
    return fecha < this.fechaMinima
      ? `Hasta ${this.diasAtraso} días atrás (desde el ${fechaCorta(this.fechaMinima)}).`
      : null;
  }

  /** El vencimiento de una cuota es posterior a la fecha de emisión. */
  protected minVencimiento(): string {
    return sumarDias(this.form.controls.fechaEmision.value || this.hoy, 1);
  }

  /** Error propio de `app-date-picker` (fecha incompleta, inválida o fuera del rango). */
  private errorDelSelector(control: AbstractControl): boolean {
    return ['dateFormat', 'dateInvalid', 'dateDisabled', 'dateMin', 'dateMax'].some((clave) =>
      control.hasError(clave),
    );
  }

  // ---- Cliente --------------------------------------------------------------------------------

  /**
   * Busca el documento escrito (al pulsar Enter o al salir del campo): primero en tus clientes y luego en SUNAT
   * o RENIEC. Si lo encuentra, completa el nombre y la dirección.
   */
  protected consultarDocumento(): void {
    const numero = this.form.controls.clienteNumero.value.replace(/\s/g, '').toUpperCase();
    // En la boleta, el tipo de documento se deduce del número: 11 dígitos de un RUC válido → RUC; 8 → DNI.
    if (!this.esFactura()) {
      const actual = this.form.controls.clienteTipo.value;
      if (actual !== '6' && rucValido(numero)) {
        this.form.controls.clienteTipo.setValue('6');
      } else if (actual === '6' && /^\d{8}$/.test(numero)) {
        this.form.controls.clienteTipo.setValue('1');
      }
    }
    const tipo = this.tipoDocumentoCliente();
    const clave = `${tipo}:${numero}`;
    if (!numero || errorDocumento(tipo, numero) || clave === this.ultimaConsulta) {
      return;
    }
    this.ultimaConsulta = clave;
    this.consulta.set({ tipo: 'buscando' });
    this.clientesApi.consultar(tipo, numero).subscribe({
      next: (datos) => {
        if (this.ultimaConsulta !== clave) {
          return;
        }
        this.form.patchValue(
          { clienteNombre: datos.nombre, clienteDireccion: datos.direccion ?? '' },
          { emitEvent: true },
        );
        this.consulta.set({ tipo: 'encontrado', origen: ORIGEN[datos.origen], aviso: datos.aviso });
        this.buscarUltimaVenta(numero);
      },
      error: (error: unknown) => {
        if (this.ultimaConsulta !== clave) {
          return;
        }
        const noEncontrado = error instanceof HttpErrorResponse && error.status === 404;
        const dato = tipo === '6' ? 'la razón social' : 'el nombre';
        this.consulta.set({
          tipo: 'no-encontrado',
          mensaje: noEncontrado
            ? `No lo encontramos: escribe ${dato}. Quedará guardado para la próxima.`
            : `No pudimos buscarlo ahora: escribe ${dato}.`,
        });
      },
    });
  }

  protected buscarPorNombre(event: Event): void {
    this.busquedaNombre$.next((event.target as HTMLInputElement).value);
  }

  protected elegirCliente(cliente: Cliente): void {
    this.sugerencias.set([]);
    this.ultimaConsulta = `${cliente.tipoDocumento}:${cliente.numeroDocumento}`;
    if (!this.esFactura()) {
      this.form.controls.clienteTipo.setValue(cliente.tipoDocumento);
    }
    this.form.patchValue({
      conCliente: true,
      clienteNumero: cliente.numeroDocumento,
      clienteNombre: cliente.nombre,
      clienteDireccion: cliente.direccion ?? '',
    });
    this.consulta.set({ tipo: 'encontrado', origen: ORIGEN.Cliente, aviso: null });
    this.buscarUltimaVenta(cliente.numeroDocumento);
  }

  // ---- Atajos: repetir la última venta e ítems frecuentes -------------------------------------

  /** Busca la última venta al cliente; si falla, simplemente no se ofrece repetirla. */
  private buscarUltimaVenta(numero: string): void {
    if (!numero || numero === this.documentoUltimaVenta) return;
    this.documentoUltimaVenta = numero;
    this.api.ultimaVenta(numero).subscribe({
      next: (venta) => {
        if (this.documentoUltimaVenta === numero) {
          this.ultimaVenta.set(venta && venta.items.length > 0 ? venta : null);
        }
      },
      error: () => this.ultimaVenta.set(null),
    });
  }

  private cargarFrecuentes(moneda: string): void {
    this.api.itemsFrecuentes(moneda).subscribe({
      next: (items) => this.frecuentes.set(items),
      error: () => this.frecuentes.set([]),
    });
  }

  /** Reemplaza los ítems por los de la última venta al cliente (y su moneda); se pueden ajustar antes de emitir. */
  protected async repetirUltimaVenta(): Promise<void> {
    const venta = this.ultimaVenta();
    if (!venta) return;
    const hayItems = this.items.controls.some((_, i) => this.itemConDatos(i));
    if (hayItems) {
      const ok = await this.confirm.preguntar({
        titulo: '¿Repetir la última venta?',
        mensaje: `Los ítems que escribiste se reemplazarán por los ${venta.items.length} de ${venta.serieNumero}. Podrás cambiarlos antes de emitir.`,
        aceptar: 'Sí, repetir',
      });
      if (!ok) return;
    }
    if (venta.moneda !== this.form.controls.moneda.value) {
      this.form.controls.moneda.setValue(venta.moneda);
    }
    const exporta = this.exportacion();
    this.items.clear();
    for (const item of venta.items) {
      const fila = this.nuevoItem(exporta ? '40' : item.tipoAfectacionIgv);
      fila.patchValue({
        descripcion: item.descripcion,
        cantidad: formatearNumero(item.cantidad),
        precio: formatearNumero(item.precioUnitario),
      });
      this.items.push(fila);
    }
    this.toast.mostrar(
      `Ítems de ${venta.serieNumero} copiados. Revisa cantidades y precios.`,
      'ok',
    );
    this.enfocar('item-cant-0');
  }

  /** Agrega un ítem frecuente en la fila vacía del final (o en una nueva) con cantidad 1. */
  protected agregarFrecuente(frecuente: ItemFrecuente): void {
    let indice = this.items.length - 1;
    if (this.itemConDatos(indice)) {
      this.agregarItem();
      indice = this.items.length - 1;
    }
    this.items.at(indice).patchValue({
      descripcion: frecuente.descripcion,
      cantidad: formatearNumero(1),
      precio: formatearNumero(frecuente.precioUnitario),
      afectacion: this.exportacion() ? '40' : frecuente.tipoAfectacionIgv,
    });
    this.enfocar(`item-cant-${indice}`);
  }

  protected cerrarSugerencias(): void {
    setTimeout(() => this.sugerencias.set([]), 150);
  }

  // ---- Errores --------------------------------------------------------------------------------

  protected errorNumero(): string | null {
    const control = this.form.controls.clienteNumero;
    if (!this.conCliente() || !(control.dirty || this.enviado())) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    return errorDocumento(this.tipoDocumentoCliente(), control.value);
  }

  protected errorNombre(): string | null {
    const control = this.form.controls.clienteNombre;
    if (!this.conCliente() || !this.enviado()) {
      return null;
    }
    if (control.hasError('api')) {
      return control.getError('api') as string;
    }
    if (!control.value.trim()) {
      return this.esRuc()
        ? 'Escribe la razón social del cliente.'
        : 'Escribe el nombre del cliente.';
    }
    return control.hasError('maxlength') ? 'Es demasiado largo.' : null;
  }

  /**
   * Error de un campo del ítem. Se muestra al intentar emitir o después de escribir en él (no solo por pasar
   * por encima con el teclado, que es lo normal al llenar rápido).
   */
  protected errorItem(indice: number, campo: 'descripcion' | 'cantidad' | 'precio'): string | null {
    const control = this.items.at(indice).get(campo)!;
    if (!this.enviado() && !control.dirty) {
      return null;
    }
    return errorCampo(control, true, {
      required: campo === 'descripcion' ? 'Escribe qué vendes.' : 'Escribe un número.',
      numero: 'Escribe un número.',
      min: campo === 'cantidad' ? 'Escribe la cantidad.' : 'Escribe el precio.',
      maxlength: 'Máximo 500 caracteres.',
    });
  }

  protected errorSerie(): string | null {
    return errorCampo(this.form.controls.serie, this.enviado(), { required: 'Elige la serie.' });
  }

  // ---- Emitir ---------------------------------------------------------------------------------

  /**
   * Valida, pide confirmación (una vez emitido y enviado a SUNAT, el comprobante ya no se puede modificar) y
   * emite. Enter en la ventana confirma; Escape o "Revisar" vuelven al formulario sin emitir.
   */
  protected async emitir(): Promise<void> {
    if (this.emitiendo() || this.confirmando) {
      return;
    }
    this.quitarItemsVacios();
    this.enviado.set(true);
    this.errores.set([]);
    this.form.markAllAsTouched();
    const cuotasMal =
      this.esFactura() &&
      this.alCredito() &&
      (this.errorCuotas() !== null ||
        this.cuotas.controls.some(
          (_, i) => this.errorCuota(i, 'monto') || this.errorCuota(i, 'fechaVencimiento'),
        ));
    if (
      this.form.invalid ||
      this.errorNumero() ||
      this.errorNombre() ||
      this.errorFecha() ||
      this.hayErrorOperacion() ||
      cuotasMal
    ) {
      this.errores.set(['Revisa los datos marcados en rojo.']);
      return;
    }

    this.confirmando = true;
    const confirmado = await this.confirm.preguntar(this.preguntaConfirmacion());
    this.confirmando = false;
    if (!confirmado) {
      return;
    }

    this.emitiendo.set(true);
    this.api.emitir(this.datos()).subscribe({
      next: (comprobante) => {
        this.emitiendo.set(false);
        this.resultado.set(comprobante);
        const mensaje = mensajeResultado(comprobante);
        this.toast.mostrar(mensaje.texto, mensaje.aviso);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Enter empieza la siguiente venta sin tocar el mouse.
        setTimeout(() => this.botonEmitirOtro()?.nativeElement.focus({ preventScroll: true }));
      },
      error: (error: unknown) => {
        this.emitiendo.set(false);
        this.mostrarErrores(error);
      },
    });
  }

  /** "¿Emitir la boleta? Se emitirá la boleta por S/ 115.00 y se enviará a SUNAT." */
  private preguntaConfirmacion() {
    const tipo = this.esNota()
      ? this.tipo() === '07'
        ? 'nota de crédito electrónica'
        : 'nota de débito electrónica'
      : this.esFactura()
        ? 'factura electrónica'
        : 'boleta electrónica';
    const fecha = this.form.controls.fechaEmision.value;
    const importe = (monto: number, simbolo = this.simbolo()) =>
      `${simbolo}${monto.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const total = importe(this.totalAPagar());
    const detalles: string[] = [];
    if (this.esFactura()) {
      const operacion = TIPOS_OPERACION_FACTURA.find((o) => o.codigo === this.operacion());
      if (this.operacion() !== OPERACION_VENTA_INTERNA && operacion) {
        detalles.push(operacion.nombre.toLowerCase());
      }
      if (this.montoDetraccion() !== null) {
        detalles.push(`detracción de ${importe(this.montoDetraccion()!, 'S/ ')}`);
      }
      if (this.montoPercepcion() !== null) {
        detalles.push(`percepción de ${importe(this.montoPercepcion()!, 'S/ ')}`);
      }
      if (this.conRetencion()) {
        detalles.push(`retención del IGV de ${importe(this.montoRetencion())}`);
      }
      if (this.esAnticipo()) {
        detalles.push('como factura de anticipo');
      }
      if (this.anticiposElegidos().length > 0) {
        const n = this.anticiposElegidos().length;
        detalles.push(`descontando ${n} ${n === 1 ? 'anticipo' : 'anticipos'}`);
      }
    }
    return {
      titulo: `¿Emitir la ${tipo}?`,
      mensaje:
        `Se emitirá la ${tipo}${this.esFactura() && this.alCredito() ? ' al crédito' : ''} por ${total}` +
        (detalles.length > 0 ? ` (${detalles.join(', ')})` : '') +
        (fecha !== this.hoy ? ` con fecha ${fechaCorta(fecha)}` : '') +
        ' y se enviará a SUNAT. ¿Deseas continuar?',
      aceptar: this.esNota()
        ? 'Sí, emitir nota'
        : this.esFactura()
          ? 'Sí, emitir factura'
          : 'Sí, emitir boleta',
      cancelar: 'Revisar',
    };
  }

  /** Limpia el formulario para otra venta del mismo tipo, serie y moneda. */
  protected nuevo(): void {
    const serie = this.form.controls.serie.value;
    const moneda = this.form.controls.moneda.value;
    this.form.reset({
      serie,
      moneda,
      fechaEmision: this.hoy,
      formaPago: 'Contado',
      conCliente: this.esFactura(),
      clienteTipo: this.esFactura() ? '6' : '1',
    });
    this.cuotas.clear();
    this.operacionAnterior = OPERACION_VENTA_INTERNA;
    this.anticiposDisponibles.set(null);
    this.items.clear();
    this.items.push(this.nuevoItem());
    this.consulta.set({ tipo: 'nada' });
    this.ultimaVenta.set(null);
    this.documentoUltimaVenta = '';
    this.ultimaConsulta = '';
    this.enviado.set(false);
    this.errores.set([]);
    this.resultado.set(null);
    this.clave = nuevaClaveIdempotencia();
    this.cargarSeries();
    this.enfocar(this.esFactura() ? 'emitir-cli-num' : 'item-desc-0');
  }

  /** Título y explicación del resultado (lo que se muestra arriba del detalle). */
  protected readonly mensaje = computed(() => {
    const r = this.resultado();
    return r ? mensajeResultado(r) : null;
  });

  protected actualizarResultado(comprobante: ComprobanteDetalle): void {
    this.resultado.set(comprobante);
  }

  /** Las filas en blanco (por ejemplo, la que agregó Enter al final) no se envían. */
  private quitarItemsVacios(): void {
    for (let i = this.items.length - 1; i >= 0 && this.items.length > 1; i--) {
      if (!this.itemConDatos(i)) {
        this.items.removeAt(i);
      }
    }
  }

  private datos(): DatosEmision {
    const v = this.form.getRawValue();
    const items = v.items as {
      codigo: string;
      descripcion: string;
      cantidad: string;
      precio: string;
      descuento: string;
      afectacion: string;
    }[];
    return {
      tipoDocumento: this.tipo(),
      serie: v.serie,
      moneda: v.moneda,
      fechaEmision: v.fechaEmision === this.hoy ? null : v.fechaEmision,
      formaPago: this.esFactura() ? v.formaPago : 'Contado',
      cuotas:
        this.esFactura() && v.formaPago === 'Credito'
          ? v.cuotas.map((c) => ({
              monto: leerNumero(c.monto) ?? 0,
              fechaVencimiento: c.fechaVencimiento,
            }))
          : null,
      // El cliente siempre va con sus datos: la API lo enlaza con el registrado o lo registra si es nuevo.
      cliente: this.conCliente()
        ? {
            tipoDocumento: this.tipoDocumentoCliente(),
            numeroDocumento: v.clienteNumero.replace(/\s/g, '').toUpperCase(),
            nombre: v.clienteNombre.trim(),
            direccion: textoONull(v.clienteDireccion),
          }
        : null,
      items: items.map((i) => ({
        codigo: i.codigo,
        descripcion: i.descripcion.trim(),
        cantidad: leerNumero(i.cantidad) ?? 0,
        precioUnitario: leerNumero(i.precio) ?? 0,
        tipoAfectacionIgv: i.afectacion,
        descuentoMonto: leerNumero(i.descuento) ?? 0,
      })),
      claveIdempotencia: this.clave,
      ...this.datosOperacion(),
      nota:
        this.esNota() && this.origenNota()
          ? {
              documentoModificadoIdPublico: this.origenNota()!.idPublico,
              motivoCodigo: v.motivoNotaCodigo,
              sustento: v.motivoNota.trim(),
            }
          : null,
    };
  }

  /** Tipo de operación, tipo de cambio, detracción, percepción, retención y anticipos (solo factura). */
  private datosOperacion(): Partial<DatosEmision> {
    const v = this.form.getRawValue();
    const tipoCambio = v.moneda === 'PEN' ? null : leerNumero(v.tipoCambio);
    if (!this.esFactura()) {
      return { tipoCambio };
    }
    const anticipos = this.anticiposElegidos().map((a) => a.idPublico);
    return {
      tipoOperacion: this.operacion(),
      tipoCambio,
      detraccion: this.conDetraccion()
        ? {
            codigo: v.detraccionCodigo,
            porcentaje: leerNumero(v.detraccionPorcentaje) ?? 0,
            cuenta: textoONull(v.detraccionCuenta),
            medioPago: textoONull(v.detraccionMedioPago),
          }
        : null,
      percepcion: this.conPercepcion() ? { codigo: v.percepcionCodigo } : null,
      retencionIgv: this.conRetencion(),
      esAnticipo: this.esAnticipo(),
      anticipos: anticipos.length > 0 ? anticipos : null,
    };
  }

  private cargarNota(origen: ComprobanteDetalle, tipo: TipoComprobante): void {
    this.origenNota.set(origen);
    this.tipo.set(tipo);
    this.form.controls.motivoNota.setValidators([Validators.required, Validators.maxLength(500)]);
    this.form.controls.motivoNota.updateValueAndValidity({ emitEvent: false });
    this.form.controls.motivoNotaCodigo.setValidators(Validators.required);
    this.form.controls.motivoNotaCodigo.updateValueAndValidity({ emitEvent: false });
    this.catalogosApi.obtener(tipo === '07' ? '09' : '10').subscribe({
      // Los motivos que anulan la venta completa (01, 02 y 06) también piden el permiso de anular.
      next: (catalogo) =>
        this.motivosNota.set(
          tipo === '07' && !this.auth.tienePermiso(PERMISOS.comprobantesAnular)
            ? catalogo.items.filter((m) => !MOTIVOS_NC_ANULACION.includes(m.codigo))
            : catalogo.items,
        ),
      error: () => this.errores.set(['No pudimos cargar los motivos SUNAT de la nota.']),
    });
    this.form.patchValue({
      moneda: origen.moneda,
      conCliente: true,
      clienteTipo: origen.clienteTipoDocumento,
      clienteNumero: origen.clienteNumeroDocumento,
      clienteNombre: origen.clienteNombre,
      clienteDireccion: origen.clienteDireccion ?? '',
    });
    this.items.clear();
    for (const item of origen.items)
      this.items.push(
        this.fb.nonNullable.group(
          {
            codigo: [item.codigo ?? ''],
            descripcion: [item.descripcion, [Validators.required, Validators.maxLength(500)]],
            cantidad: [formatearNumero(item.cantidad), mayorACero],
            precio: [formatearNumero(item.precioUnitario), mayorACero],
            descuento: [''],
            afectacion: [item.tipoAfectacionIgv],
          },
          { validators: descuentoItem },
        ),
      );
    this.elegirSerie();
  }

  /**
   * Pone los errores de la API junto a su campo (cliente, ítems, serie) y el resto arriba del botón.
   * Los nombres de la API son como `items[2].precioUnitario` o `cliente.numeroDocumento`.
   */
  private mostrarErrores(error: unknown): void {
    const porCampo = erroresPorCampo(error);
    const generales: string[] = [];
    for (const [campo, mensaje] of Object.entries(porCampo)) {
      const control = this.controlDeCampo(campo);
      if (control) {
        control.setErrors({ ...(control.errors ?? {}), api: mensaje });
        control.markAsTouched();
      } else {
        generales.push(mensaje);
      }
    }
    if (Object.keys(porCampo).length === 0) {
      const sinConexion = error instanceof HttpErrorResponse && error.status === 0;
      generales.push(
        sinConexion
          ? 'No pudimos conectar con el servidor. Revisa tu internet y vuelve a pulsar Emitir: no se emitirá dos veces.'
          : mensajeDeError(error),
      );
    } else if (generales.length === 0) {
      generales.push('Revisa los datos marcados en rojo.');
    }
    this.errores.set(generales);
  }

  private controlDeCampo(campo: string): AbstractControl | null {
    const item = /^items\[(\d+)\]\.(\w+)$/.exec(campo);
    if (item) {
      const grupo = this.items.at(Number(item[1]));
      const nombre = (
        {
          descripcion: 'descripcion',
          cantidad: 'cantidad',
          precioUnitario: 'precio',
          descuentoMonto: 'descuento',
        } as Record<string, string>
      )[item[2]];
      return grupo && nombre ? grupo.get(nombre) : null;
    }
    const mapa: Record<string, string> = {
      serie: 'serie',
      moneda: 'moneda',
      fechaEmision: 'fechaEmision',
      'cliente.tipoDocumento': 'clienteNumero',
      'cliente.numeroDocumento': 'clienteNumero',
      'cliente.nombre': 'clienteNombre',
      'cliente.direccion': 'clienteDireccion',
      tipoCambio: 'tipoCambio',
      'detraccion.codigo': 'detraccionCodigo',
      'detraccion.porcentaje': 'detraccionPorcentaje',
      'detraccion.cuenta': 'detraccionCuenta',
      retencion: 'retencionIgv',
    };
    return mapa[campo] ? this.form.get(mapa[campo]) : null;
  }

  /** Si la serie del formulario no es del tipo elegido (o no hay ninguna), pone la primera activa. */
  private elegirSerie(): void {
    const primera = this.seriesDelTipo()[0]?.codigo ?? '';
    if (!this.seriesDelTipo().some((s) => s.codigo === this.form.controls.serie.value)) {
      // Sin evento: no hace falta volver a consultar las series que se acaban de cargar.
      this.form.controls.serie.setValue(primera, { emitEvent: false });
    }
    this.serieElegida.set(this.form.controls.serie.value);
  }

  /** Cuota de la factura al crédito. */
  private nuevaCuota(monto: number, fechaVencimiento: string) {
    return this.fb.nonNullable.group({
      codigo: [''],
      monto: [formatearNumero(Math.round(monto * 100) / 100), mayorACero],
      fechaVencimiento: [fechaVencimiento],
    });
  }

  /** Fila nueva: cantidad y precio en 0.00 (si se queda así y sin descripción, no se envía). */
  private nuevoItem(afectacion = '10') {
    return this.fb.nonNullable.group(
      {
        descripcion: ['', [Validators.required, Validators.maxLength(500)]],
        cantidad: ['0.00', mayorACero],
        precio: ['0.00', mayorACero],
        /** Descuento en importe con IGV (lo que el cliente deja de pagar por la línea); vacío = sin descuento. */
        descuento: [''],
        afectacion: [afectacion],
      },
      { validators: descuentoItem },
    );
  }
}
