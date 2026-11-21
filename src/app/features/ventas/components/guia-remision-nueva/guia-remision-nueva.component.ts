import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { startWith } from 'rxjs';

import { TIPOS_DOCUMENTO } from '../../../../core/models/cliente.model';
import { NOMBRE_TIPO_COMPROBANTE } from '../../../../core/models/comprobante.model';
import { Ubigeo } from '../../../../core/models/empresa.model';
import {
  CODIGO_TIPO_GUIA,
  ConductorGuiaRemision,
  DOCUMENTOS_CON_RUC,
  DOCUMENTOS_CONDUCTOR,
  DOCUMENTOS_RELACIONADOS,
  DatosGuiaRemision,
  GuiaRemisionDetalle,
  LETRA_SERIE_GUIA,
  MAXIMO_DOCUMENTOS_GUIA,
  MOTIVO_OTROS,
  MOTIVOS_NO_DISPONIBLES,
  PagadorFlete,
  ParteGuiaRemision,
  PuntoGuiaRemision,
  TRANSPORTE_PRIVADO,
  TRANSPORTE_PUBLICO,
  TipoGuiaRemision,
  UNIDADES_BIEN,
  UNIDADES_PESO,
  destinatarioEsLaEmpresa,
  numeroGuia,
  requiereComprador,
  requiereEstablecimientos,
  requiereProveedor,
  requiereTransportista,
  requiereVehiculo,
  vistaEstadoGuia,
} from '../../../../core/models/guia-remision.model';
import { numeroCompleto, Serie } from '../../../../core/models/serie.model';
import { CatalogosApi, ItemCatalogoSunat } from '../../../../core/services/api/catalogos.api';
import { ClientesApi } from '../../../../core/services/api/clientes.api';
import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { GuiasRemisionApi } from '../../../../core/services/api/guias-remision.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { nuevaClaveIdempotencia } from '../../../../core/utils/claves';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru } from '../../../../core/utils/fechas';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { formatearNumero, leerNumero, mayorACero } from '../../../../core/utils/numeros';
import { DatePickerComponent } from '../../../../shared/components/date-picker/date-picker.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { UbigeoSelectComponent } from '../../../../shared/components/ubigeo-select/ubigeo-select.component';
import { GuiaRemisionDetalleComponent } from '../guia-remision-detalle/guia-remision-detalle.component';

/** Placa: 6 a 8 letras o números (el guion se quita). La misma regla que la API (`ReglasGuiaRemision`). */
const PLACA = /^[A-Z0-9]{6,8}$/;
/** Licencia de conducir: 9 a 10 letras o números. */
const LICENCIA = /^[A-Z0-9]{9,10}$/;
/** Registro MTC: hasta 20 letras o números. */
const MTC = /^[A-Z0-9]{1,20}$/;
/** Serie y número de un comprobante o guía relacionada (`F001-123`). */
const SERIE_NUMERO = /^[A-Z0-9]{1,4}-\d{1,8}$/;
/** Documento distinto de RUC y DNI: hasta 15 letras, números o guiones. */
const DOCUMENTO_GENERAL = /^[A-Za-z0-9-]{1,15}$/;

/** Partes de la guía que se identifican con documento y nombre. */
export type NombreParte = 'destinatario' | 'proveedor' | 'comprador' | 'remitente' | 'pagador';

/** Texto de cada parte para títulos y mensajes. */
const TEXTO_PARTE: Record<NombreParte, { titulo: string; de: string }> = {
  destinatario: { titulo: 'Destinatario', de: 'del destinatario' },
  proveedor: { titulo: 'Proveedor', de: 'del proveedor' },
  comprador: { titulo: 'Comprador', de: 'del comprador' },
  remitente: { titulo: 'Remitente', de: 'del remitente' },
  pagador: { titulo: 'Quién paga el flete', de: 'de quien paga el flete' },
};

/** Fila de un documento relacionado en el formulario. */
type FormGroupDocumento = FormGroup<{
  tipoDocumento: FormControl<string>;
  numero: FormControl<string>;
  rucEmisor: FormControl<string>;
}>;

/** Resultado de emitir: la guía y, si no se pudo enviar, por qué. */
interface ResultadoGuia {
  guia: GuiaRemisionDetalle;
  errorEnvio: string | null;
}

/**
 * Emitir una guía de remisión electrónica (remitente o transportista) con todos los datos de la GRE 2.0: motivo,
 * partes según el motivo, establecimientos, transporte público o privado (o vehículo M1/L), conductor, documentos
 * relacionados y bienes. Se registra en la API y se envía a SUNAT en el mismo paso; si el envío falla, la guía queda
 * registrada y se puede enviar desde la lista. Contrato en `InvoiceSystemPE-API/docs/ETAPA-8-GRE-INTEGRACION.md`.
 */
@Component({
  selector: 'app-guia-remision-nueva',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NgTemplateOutlet,
    IconComponent,
    DatePickerComponent,
    UbigeoSelectComponent,
    GuiaRemisionDetalleComponent,
  ],
  templateUrl: './guia-remision-nueva.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuiaRemisionNuevaComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(GuiasRemisionApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly catalogos = inject(CatalogosApi);
  private readonly clientes = inject(ClientesApi);
  private readonly empresas = inject(EmpresasApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly hoy = hoyPeru();
  protected readonly empresa = this.auth.empresa;
  protected readonly tiposDocumento = TIPOS_DOCUMENTO;
  protected readonly documentosConductor = DOCUMENTOS_CONDUCTOR;
  protected readonly unidadesBien = UNIDADES_BIEN;
  protected readonly unidadesPeso = UNIDADES_PESO;
  protected readonly publico = TRANSPORTE_PUBLICO;
  protected readonly privado = TRANSPORTE_PRIVADO;
  protected readonly maximoDocumentos = MAXIMO_DOCUMENTOS_GUIA;
  protected readonly mensajesFecha = { dateMin: 'El traslado no puede empezar antes de hoy.' };

  protected readonly series = signal<Serie[]>([]);
  protected readonly cargandoSeries = signal(true);
  private readonly catalogoMotivos = signal<ItemCatalogoSunat[]>([]);
  protected readonly modalidades = signal<ItemCatalogoSunat[]>([]);
  private readonly catalogoDocumentos = signal<ItemCatalogoSunat[]>([]);
  protected readonly ubigeoPartidaInicial = signal<Ubigeo | null>(null);
  protected readonly enviado = signal(false);
  protected readonly emitiendo = signal(false);
  protected readonly buscando = signal<NombreParte | 'transportista' | null>(null);
  protected readonly avisos = signal<Partial<Record<NombreParte, string>>>({});
  protected readonly errorGeneral = signal<string | null>(null);
  protected readonly resultado = signal<ResultadoGuia | null>(null);

  /** Una por intento: si se corta la conexión y se vuelve a pulsar, la API devuelve la misma guía. */
  private clave = nuevaClaveIdempotencia();

  protected readonly form = this.fb.nonNullable.group({
    tipo: this.fb.nonNullable.control<TipoGuiaRemision>('Remitente'),
    serie: ['', Validators.required],
    fechaInicioTraslado: [this.hoy, Validators.required],
    motivoTraslado: ['01'],
    descripcionMotivo: [''],
    modalidadTransporte: [TRANSPORTE_PUBLICO],
    vehiculoM1L: [false],
    observaciones: [''],
    destinatario: this.nuevaParte(),
    proveedor: this.nuevaParte(),
    comprador: this.nuevaParte(),
    remitente: this.nuevaParte(),
    pagadorFlete: this.fb.nonNullable.control<PagadorFlete>('Remitente'),
    pagador: this.nuevaParte(),
    partida: this.nuevoPunto(),
    llegada: this.nuevoPunto(),
    transportista: this.fb.nonNullable.group({ ruc: [''], razonSocial: [''], registroMtc: [''] }),
    registroMtc: [''],
    vehiculoPlaca: [''],
    conductor: this.fb.nonNullable.group({
      tipoDocumento: ['1'],
      numeroDocumento: [''],
      nombres: [''],
      apellidos: [''],
      licencia: [''],
    }),
    documentos: this.fb.array<FormGroupDocumento>([]),
    pesoBruto: ['', [Validators.required, mayorACero]],
    unidadPeso: ['KGM', Validators.required],
    items: this.fb.array([this.nuevoItem()]),
  });

  protected readonly items = this.form.controls.items as FormArray;
  protected readonly documentos = this.form.controls.documentos as FormArray;
  private readonly valor = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  protected readonly tipo = computed(() => this.valor().tipo ?? 'Remitente');
  protected readonly esRemitente = computed(() => this.tipo() === 'Remitente');
  private readonly motivo = computed(() =>
    this.esRemitente() ? (this.valor().motivoTraslado ?? null) : null,
  );
  private readonly m1l = computed(() => this.esRemitente() && !!this.valor().vehiculoM1L);
  protected readonly conTransportista = computed(() =>
    requiereTransportista(this.tipo(), this.valor().modalidadTransporte ?? null, this.m1l()),
  );
  protected readonly conVehiculo = computed(() =>
    requiereVehiculo(this.tipo(), this.valor().modalidadTransporte ?? null, this.m1l()),
  );
  protected readonly conEstablecimientos = computed(() =>
    requiereEstablecimientos(this.tipo(), this.motivo()),
  );
  protected readonly conDescripcionMotivo = computed(() => this.motivo() === MOTIVO_OTROS);
  /** Partes que se piden según el tipo, el motivo y quién paga el flete (en el orden en que se muestran). */
  protected readonly partes = computed<NombreParte[]>(() => {
    const tipo = this.tipo();
    const motivo = this.motivo();
    const lista: NombreParte[] = [];
    if (tipo === 'Transportista') {
      lista.push('remitente');
    }
    if (!destinatarioEsLaEmpresa(tipo, motivo)) {
      lista.push('destinatario');
    }
    if (requiereProveedor(tipo, motivo)) {
      lista.push('proveedor');
    }
    if (requiereComprador(tipo, motivo)) {
      lista.push('comprador');
    }
    if (tipo === 'Transportista' && this.valor().pagadorFlete === 'Tercero') {
      lista.push('pagador');
    }
    return lista;
  });
  protected readonly destinatarioEsEmpresa = computed(() =>
    destinatarioEsLaEmpresa(this.tipo(), this.motivo()),
  );
  /** Motivos del catálogo 20 sin los que exigen DAM (importación, exportación, mercancía extranjera). */
  protected readonly motivos = computed(() =>
    this.catalogoMotivos().filter((m) => !MOTIVOS_NO_DISPONIBLES.includes(m.codigo)),
  );
  /** Documentos relacionados (catálogo 61) que admite el tipo de guía. */
  protected readonly tiposDocumentoRelacionado = computed(() =>
    this.catalogoDocumentos().filter((d) =>
      DOCUMENTOS_RELACIONADOS[this.tipo()].includes(d.codigo),
    ),
  );
  protected readonly seriesDelTipo = computed(() =>
    this.series().filter((s) => s.activo && s.tipoDocumento === CODIGO_TIPO_GUIA[this.tipo()]),
  );
  protected readonly letraSerie = computed(() => LETRA_SERIE_GUIA[this.tipo()]);
  protected readonly nombreTipo = computed(
    () => NOMBRE_TIPO_COMPROBANTE[CODIGO_TIPO_GUIA[this.tipo()]],
  );
  protected readonly siguiente = computed(() => {
    const serie = this.seriesDelTipo().find((s) => s.codigo === this.valor().serie);
    return serie ? numeroCompleto(serie.codigo, serie.siguienteNumero).split('-')[1] : '';
  });

  constructor() {
    this.seriesApi.listar().subscribe({
      next: (series) => {
        this.series.set(series);
        this.cargandoSeries.set(false);
        this.elegirSerie();
      },
      error: () => this.cargandoSeries.set(false),
    });
    this.catalogos.obtener('20').subscribe({ next: (c) => this.catalogoMotivos.set(c.items) });
    this.catalogos.obtener('18').subscribe({ next: (c) => this.modalidades.set(c.items) });
    this.catalogos.obtener('61').subscribe({ next: (c) => this.catalogoDocumentos.set(c.items) });
    // El punto de partida propone la dirección fiscal de la empresa (se puede cambiar).
    this.empresas.obtenerActual().subscribe({
      next: (e) => {
        if (!this.form.controls.partida.controls.direccion.value) {
          this.ubigeoPartidaInicial.set({
            codigo: e.ubigeo,
            distrito: e.distrito,
            provincia: e.provincia,
            departamento: e.departamento,
          });
          this.form.controls.partida.patchValue({
            direccion: e.direccion,
            ubigeo: e.ubigeo,
            codigoEstablecimiento: '0000',
          });
        }
      },
    });
    this.form.controls.tipo.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((tipo) => {
        this.elegirSerie(tipo);
        this.documentos.clear();
      });
  }

  protected grupo(nombre: NombreParte): FormGroup {
    return this.form.controls[nombre];
  }

  protected tituloParte(nombre: NombreParte): string {
    return TEXTO_PARTE[nombre].titulo;
  }

  protected avisoParte(nombre: NombreParte): string | null {
    return this.avisos()[nombre] ?? null;
  }

  protected cambiarTipo(tipo: TipoGuiaRemision): void {
    this.form.controls.tipo.setValue(tipo);
  }

  protected cambiarModalidad(codigo: string): void {
    this.form.controls.modalidadTransporte.setValue(codigo);
  }

  protected cambiarPagador(pagador: PagadorFlete): void {
    this.form.controls.pagadorFlete.setValue(pagador);
  }

  protected agregarItem(): void {
    this.items.push(this.nuevoItem());
    queueMicrotask(() =>
      document.getElementById(`guia-item-${this.items.length - 1}-descripcion`)?.focus(),
    );
  }

  protected quitarItem(indice: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(indice);
    }
  }

  protected agregarDocumento(): void {
    if (this.documentos.length >= MAXIMO_DOCUMENTOS_GUIA) {
      return;
    }
    this.documentos.push(this.nuevoDocumento());
    queueMicrotask(() =>
      document.getElementById(`guia-doc-${this.documentos.length - 1}-numero`)?.focus(),
    );
  }

  protected quitarDocumento(indice: number): void {
    this.documentos.removeAt(indice);
  }

  /** El documento relacionado pide el RUC de quien lo emitió (comprobantes y guías). */
  protected documentoConRuc(indice: number): boolean {
    return DOCUMENTOS_CON_RUC.includes(this.documentos.at(indice).get('tipoDocumento')?.value);
  }

  protected formatear(control: string, indice?: number): void {
    const c = indice === undefined ? this.form.get(control) : this.items.at(indice).get(control);
    if (c && leerNumero(c.value) !== null) {
      c.setValue(formatearNumero(c.value));
    }
  }

  /** Busca una parte por su documento (clientes de la empresa, luego SUNAT o RENIEC). */
  protected buscarParte(nombre: NombreParte): void {
    const grupo = this.form.controls[nombre];
    const tipo = grupo.controls.tipoDocumento.value;
    const numero = grupo.controls.numeroDocumento.value.trim();
    if (!['6', '1'].includes(tipo) || !/^\d{8}(\d{3})?$/.test(numero) || this.buscando()) {
      return;
    }
    this.buscando.set(nombre);
    this.avisos.update((a) => ({ ...a, [nombre]: undefined }));
    this.clientes.consultar(tipo, numero).subscribe({
      next: (d) => {
        this.buscando.set(null);
        grupo.patchValue({ nombre: d.nombre });
        if (
          nombre === 'destinatario' &&
          d.direccion &&
          !this.form.controls.llegada.controls.direccion.value
        ) {
          this.form.controls.llegada.patchValue({ direccion: d.direccion });
        }
        this.avisos.update((a) => ({ ...a, [nombre]: d.aviso ?? undefined }));
      },
      error: () => {
        this.buscando.set(null);
        this.avisos.update((a) => ({
          ...a,
          [nombre]: 'No encontramos ese documento. Escribe el nombre a mano.',
        }));
      },
    });
  }

  protected buscarTransportista(): void {
    const grupo = this.form.controls.transportista;
    const ruc = grupo.controls.ruc.value.trim();
    if (!/^\d{11}$/.test(ruc) || this.buscando()) {
      return;
    }
    this.buscando.set('transportista');
    this.clientes.consultar('6', ruc).subscribe({
      next: (d) => {
        this.buscando.set(null);
        grupo.patchValue({ razonSocial: d.nombre });
      },
      error: () => this.buscando.set(null),
    });
  }

  /**
   * Error de un campo: ruta del formulario (`destinatario.nombre`, `documentos.0.numero`) o, con índice, campo de un
   * bien.
   */
  protected error(campo: string, indice?: number): string | null {
    const ruta = indice === undefined ? campo : `items.${indice}.${campo}`;
    const control = this.form.get(ruta);
    if (!control) {
      return null;
    }
    if (control instanceof FormArray) {
      // La lista solo muestra el error que manda la API (por ejemplo, sin bienes); cada fila muestra los suyos.
      return typeof control.errors?.['api'] === 'string' ? control.errors['api'] : null;
    }
    const propio = this.errorCondicional(ruta);
    if (propio && (control.touched || this.enviado()) && !control.errors?.['api']) {
      return propio;
    }
    return errorCampo(control, this.enviado(), {
      required: 'Este dato es obligatorio.',
      pattern: ruta.endsWith('ubigeo') ? 'Elige el distrito de la lista.' : 'Revisa este dato.',
      mayorACero: 'Debe ser mayor a cero.',
    });
  }

  /** Rutas con reglas que dependen del tipo, el motivo y el transporte (en el orden del formulario). */
  private rutasCondicionales(): string[] {
    const rutas: string[] = ['descripcionMotivo', 'observaciones', 'registroMtc'];
    for (const parte of this.partes()) {
      rutas.push(`${parte}.tipoDocumento`, `${parte}.numeroDocumento`, `${parte}.nombre`);
    }
    rutas.push('partida.codigoEstablecimiento', 'llegada.codigoEstablecimiento');
    rutas.push('transportista.ruc', 'transportista.razonSocial', 'transportista.registroMtc');
    rutas.push(
      'vehiculoPlaca',
      'conductor.tipoDocumento',
      'conductor.numeroDocumento',
      'conductor.nombres',
      'conductor.apellidos',
      'conductor.licencia',
    );
    this.documentos.controls.forEach((_, i) =>
      rutas.push(
        `documentos.${i}.tipoDocumento`,
        `documentos.${i}.numero`,
        `documentos.${i}.rucEmisor`,
      ),
    );
    return rutas;
  }

  /** Reglas que dependen del tipo, el motivo y la modalidad (los mismos mensajes que la API). */
  private errorCondicional(ruta: string): string | null {
    const valor = (r: string) => String(this.form.get(r)?.value ?? '').trim();
    const [raiz, campo] = ruta.split('.');
    if (ruta === 'descripcionMotivo') {
      const texto = valor(ruta);
      return this.conDescripcionMotivo() && (!texto || texto.length > 100)
        ? 'Describe el motivo del traslado (hasta 100 caracteres).'
        : null;
    }
    if (ruta === 'observaciones') {
      return valor(ruta).length > 250 ? 'Las observaciones tienen hasta 250 caracteres.' : null;
    }
    if (ruta === 'registroMtc' || ruta === 'transportista.registroMtc') {
      const mtc = valor(ruta).toUpperCase();
      return mtc && !MTC.test(mtc) ? 'El registro MTC tiene hasta 20 letras o números.' : null;
    }
    if (raiz in TEXTO_PARTE && this.partes().includes(raiz as NombreParte)) {
      return this.errorParte(raiz as NombreParte, campo);
    }
    if (campo === 'codigoEstablecimiento' && this.conEstablecimientos()) {
      return /^\d{4}$/.test(valor(ruta))
        ? null
        : 'Indica el código de establecimiento SUNAT (4 dígitos; 0000 si es tu domicilio fiscal).';
    }
    if (raiz === 'transportista' && this.conTransportista()) {
      if (campo === 'ruc' && !/^\d{11}$/.test(valor(ruta))) {
        return 'Indica el RUC del transportista (11 dígitos).';
      }
      if (campo === 'ruc' && valor(ruta) === this.empresa()?.ruc) {
        return 'Si tu empresa hace el traslado, elige transporte privado.';
      }
      if (campo === 'razonSocial' && !valor(ruta)) {
        return 'Indica la razón social del transportista.';
      }
    }
    if ((ruta === 'vehiculoPlaca' || raiz === 'conductor') && this.conVehiculo()) {
      return this.errorVehiculo(ruta, valor(ruta));
    }
    if (raiz === 'documentos') {
      return this.errorDocumento(Number(campo), ruta.split('.')[2]);
    }
    return null;
  }

  private errorParte(parte: NombreParte, campo: string): string | null {
    const grupo = this.form.controls[parte].getRawValue();
    const de = TEXTO_PARTE[parte].de;
    const numero = grupo.numeroDocumento.trim();
    if (campo === 'tipoDocumento' && !grupo.tipoDocumento) {
      return `Elige el tipo de documento ${de}.`;
    }
    if (campo === 'numeroDocumento') {
      if (grupo.tipoDocumento === '6' && !/^\d{11}$/.test(numero)) {
        return `El RUC ${de} tiene 11 dígitos.`;
      }
      if (grupo.tipoDocumento === '1' && !/^\d{8}$/.test(numero)) {
        return `El DNI ${de} tiene 8 dígitos.`;
      }
      if (!DOCUMENTO_GENERAL.test(numero)) {
        return `Indica el documento ${de} (hasta 15 letras o números).`;
      }
      if (parte === 'proveedor' && numero === this.empresa()?.ruc) {
        return 'El proveedor no puede ser tu propia empresa.';
      }
    }
    if (campo === 'nombre' && !grupo.nombre.trim()) {
      return `Indica el nombre o la razón social ${de}.`;
    }
    return null;
  }

  private errorVehiculo(ruta: string, valor: string): string | null {
    const conductor = this.form.controls.conductor.getRawValue();
    switch (ruta) {
      case 'vehiculoPlaca':
        return PLACA.test(valor.toUpperCase().replace(/[-\s]/g, ''))
          ? null
          : 'Indica la placa (6 a 8 letras o números). Ejemplo: ABC123.';
      case 'conductor.tipoDocumento':
        return valor ? null : 'Elige el tipo de documento del conductor.';
      case 'conductor.numeroDocumento':
        if (conductor.tipoDocumento === '1') {
          return /^\d{8}$/.test(valor) ? null : 'El DNI del conductor tiene 8 dígitos.';
        }
        return DOCUMENTO_GENERAL.test(valor)
          ? null
          : 'Indica el documento del conductor (hasta 15 letras o números).';
      case 'conductor.nombres':
        return valor ? null : 'Indica los nombres del conductor.';
      case 'conductor.apellidos':
        return valor ? null : 'Indica los apellidos del conductor.';
      case 'conductor.licencia':
        return LICENCIA.test(valor.toUpperCase())
          ? null
          : 'Indica la licencia (9 o 10 letras o números). Ejemplo: Q12345678.';
      default:
        return null;
    }
  }

  private errorDocumento(indice: number, campo: string): string | null {
    const documento = this.documentos.at(indice)?.getRawValue() as
      { tipoDocumento: string; numero: string; rucEmisor: string } | undefined;
    if (!documento) {
      return null;
    }
    const conRuc = DOCUMENTOS_CON_RUC.includes(documento.tipoDocumento);
    const numero = documento.numero.trim().toUpperCase();
    if (campo === 'tipoDocumento' && !documento.tipoDocumento) {
      return 'Elige el tipo de documento.';
    }
    if (campo === 'numero') {
      if (conRuc ? !SERIE_NUMERO.test(numero) : !numero || numero.length > 100) {
        return 'Escribe la serie y el número. Ejemplo: F001-123.';
      }
      const repetido = this.documentos.controls.some(
        (c, i) =>
          i < indice &&
          c.get('tipoDocumento')?.value === documento.tipoDocumento &&
          String(c.get('numero')?.value ?? '')
            .trim()
            .toUpperCase() === numero,
      );
      if (repetido) {
        return 'Ya relacionaste este documento.';
      }
    }
    if (campo === 'rucEmisor' && conRuc && !/^\d{11}$/.test(documento.rucEmisor.trim())) {
      return 'Indica el RUC de quien lo emitió (11 dígitos).';
    }
    return null;
  }

  private hayErrores(): boolean {
    return (
      this.form.invalid || this.rutasCondicionales().some((r) => this.errorCondicional(r) !== null)
    );
  }

  protected async emitir(): Promise<void> {
    this.enviado.set(true);
    this.errorGeneral.set(null);
    if (this.emitiendo()) {
      return;
    }
    if (this.hayErrores()) {
      this.form.markAllAsTouched();
      queueMicrotask(() =>
        (
          document.querySelector('app-guia-remision-nueva .is-invalid') as HTMLElement | null
        )?.focus(),
      );
      return;
    }
    const datos = this.datos();
    const para = datos.destinatario?.nombre ?? this.empresa()?.razonSocial ?? 'tu empresa';
    if (
      !(await this.confirm.preguntar({
        titulo: `¿Emitir la ${this.nombreTipo().toLowerCase()}?`,
        mensaje:
          `Se emitirá la guía para ${para} con ${datos.items.length} ` +
          `${datos.items.length === 1 ? 'bien' : 'bienes'} (${datos.pesoBruto} ${datos.unidadPeso}), ` +
          `con inicio del traslado el ${datos.fechaInicioTraslado.split('-').reverse().join('/')}, ` +
          'y se enviará a SUNAT.',
        aceptar: 'Sí, emitir guía',
      }))
    ) {
      return;
    }
    this.emitiendo.set(true);
    this.api.crear(datos).subscribe({
      next: (guia) => this.enviarRegistrada(guia),
      error: (error: unknown) => {
        this.emitiendo.set(false);
        if (!aplicarErroresApi(this.form, error)) {
          this.errorGeneral.set(mensajeDeError(error, 'No pudimos registrar la guía.'));
        }
      },
    });
  }

  /** La guía ya está registrada (tiene número): se envía a SUNAT. */
  private enviarRegistrada(guia: GuiaRemisionDetalle): void {
    this.clave = nuevaClaveIdempotencia();
    this.api.enviar(guia.idPublico).subscribe({
      next: (actual) => this.terminar({ guia: actual, errorEnvio: null }),
      error: (error: unknown) =>
        this.terminar({
          guia,
          errorEnvio: mensajeDeError(error, 'No pudimos enviarla a SUNAT.'),
        }),
    });
  }

  private terminar(resultado: ResultadoGuia): void {
    this.emitiendo.set(false);
    this.resultado.set(resultado);
    const numero = numeroGuia(resultado.guia);
    if (resultado.errorEnvio) {
      this.toast.mostrar(`Guía ${numero} registrada, pero no se envió a SUNAT.`, 'err');
    } else {
      const vista = vistaEstadoGuia(resultado.guia.estado);
      this.toast.mostrar(
        `Guía ${numero}: ${vista.texto.toLowerCase()}.`,
        vista.clase === 'is-ok' ? 'ok' : vista.clase === 'is-err' ? 'err' : 'info',
      );
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected actualizarResultado(guia: GuiaRemisionDetalle): void {
    this.resultado.set({ guia, errorEnvio: null });
  }

  /** Nueva guía: conserva tipo, serie, motivo, partida y transporte (suelen repetirse); limpia partes y bienes. */
  protected nueva(): void {
    this.resultado.set(null);
    this.enviado.set(false);
    this.avisos.set({});
    this.form.patchValue({ fechaInicioTraslado: this.hoy, pesoBruto: '', observaciones: '' });
    for (const parte of ['destinatario', 'proveedor', 'comprador'] as NombreParte[]) {
      this.form.controls[parte].patchValue({ numeroDocumento: '', nombre: '' });
    }
    this.form.controls.llegada.patchValue({ direccion: '', ubigeo: '', codigoEstablecimiento: '' });
    this.documentos.clear();
    this.items.clear();
    this.items.push(this.nuevoItem());
    this.form.markAsUntouched();
    this.seriesApi.listar().subscribe({ next: (series) => this.series.set(series) });
  }

  private datos(): DatosGuiaRemision {
    const v = this.form.getRawValue();
    const remitente = v.tipo === 'Remitente';
    const partes = this.partes();
    const parte = (nombre: NombreParte): ParteGuiaRemision | null =>
      partes.includes(nombre)
        ? {
            tipoDocumento: v[nombre].tipoDocumento,
            numeroDocumento: v[nombre].numeroDocumento.trim(),
            nombre: v[nombre].nombre.trim(),
          }
        : null;
    const punto = (p: typeof v.partida): PuntoGuiaRemision => ({
      ubigeo: p.ubigeo,
      direccion: p.direccion.trim(),
      codigoEstablecimiento: this.conEstablecimientos()
        ? textoONull(p.codigoEstablecimiento)
        : null,
    });
    const conductor: ConductorGuiaRemision | null = this.conVehiculo()
      ? {
          tipoDocumento: v.conductor.tipoDocumento,
          numeroDocumento: v.conductor.numeroDocumento.trim(),
          nombres: v.conductor.nombres.trim(),
          apellidos: v.conductor.apellidos.trim(),
          licencia: v.conductor.licencia.trim().toUpperCase(),
        }
      : null;
    return {
      tipo: v.tipo,
      serie: v.serie,
      fechaInicioTraslado: v.fechaInicioTraslado,
      motivoTraslado: remitente ? v.motivoTraslado : null,
      descripcionMotivo: this.conDescripcionMotivo() ? textoONull(v.descripcionMotivo) : null,
      modalidadTransporte: remitente ? v.modalidadTransporte : null,
      vehiculoM1L: this.m1l(),
      observaciones: textoONull(v.observaciones),
      destinatario: parte('destinatario'),
      proveedor: parte('proveedor'),
      comprador: parte('comprador'),
      remitente: parte('remitente'),
      pagadorFlete: remitente ? null : v.pagadorFlete,
      pagador: parte('pagador'),
      partida: punto(v.partida),
      llegada: punto(v.llegada),
      transportista: this.conTransportista()
        ? {
            ruc: v.transportista.ruc.trim(),
            razonSocial: v.transportista.razonSocial.trim(),
            registroMtc: textoONull(v.transportista.registroMtc)?.toUpperCase() ?? null,
          }
        : null,
      registroMtc: remitente ? null : (textoONull(v.registroMtc)?.toUpperCase() ?? null),
      vehiculoPlaca: this.conVehiculo()
        ? v.vehiculoPlaca.trim().toUpperCase().replace(/[-\s]/g, '')
        : null,
      conductor,
      documentos: (
        v.documentos as { tipoDocumento: string; numero: string; rucEmisor: string }[]
      ).map((d) => ({
        tipoDocumento: d.tipoDocumento,
        numero: d.numero.trim().toUpperCase(),
        rucEmisor: DOCUMENTOS_CON_RUC.includes(d.tipoDocumento) ? textoONull(d.rucEmisor) : null,
      })),
      items: v.items.map(
        (i: { codigo: string; descripcion: string; unidadMedida: string; cantidad: string }) => ({
          codigo: textoONull(i.codigo),
          descripcion: i.descripcion.trim(),
          unidadMedida: i.unidadMedida,
          cantidad: leerNumero(i.cantidad) ?? 0,
        }),
      ),
      claveIdempotencia: this.clave,
      pesoBruto: leerNumero(v.pesoBruto) ?? 0,
      unidadPeso: v.unidadPeso,
    };
  }

  /** Elige la primera serie activa del tipo (o deja vacío si no hay). */
  private elegirSerie(tipo = this.form.controls.tipo.value): void {
    const series = this.series().filter(
      (s) => s.activo && s.tipoDocumento === CODIGO_TIPO_GUIA[tipo],
    );
    if (!series.some((s) => s.codigo === this.form.controls.serie.value)) {
      this.form.controls.serie.setValue(series[0]?.codigo ?? '');
    }
  }

  private nuevaParte() {
    return this.fb.nonNullable.group({ tipoDocumento: ['6'], numeroDocumento: [''], nombre: [''] });
  }

  private nuevoPunto() {
    return this.fb.nonNullable.group({
      ubigeo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      direccion: ['', [Validators.required, Validators.minLength(3)]],
      codigoEstablecimiento: [''],
    });
  }

  private nuevoDocumento(): FormGroupDocumento {
    return this.fb.nonNullable.group({
      tipoDocumento: [this.esRemitente() ? '01' : '09'],
      numero: [''],
      rucEmisor: [this.esRemitente() ? (this.empresa()?.ruc ?? '') : ''],
    });
  }

  private nuevoItem() {
    return this.fb.nonNullable.group({
      codigo: [''],
      descripcion: ['', Validators.required],
      unidadMedida: ['NIU', Validators.required],
      cantidad: ['', [Validators.required, mayorACero]],
    });
  }
}
