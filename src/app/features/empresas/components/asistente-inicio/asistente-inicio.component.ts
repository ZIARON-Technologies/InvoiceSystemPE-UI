import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { EmpresaDetalle } from '../../../../core/models/empresa.model';
import { CertificadoApi } from '../../../../core/services/api/certificado.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { aplicarErroresApi, errorCampo } from '../../../../core/utils/formularios';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import {
  PasosInicioComponent,
  TEXTOS_PASOS_INICIO,
  pasosInicio,
} from '../../../../shared/components/pasos-inicio/pasos-inicio.component';
import { CertificadoComponent } from '../certificado/certificado.component';
import { EmpresaFormComponent } from '../empresa-form/empresa-form.component';

/** Pasos del asistente después de crear la cuenta (el índice coincide con `TEXTOS_PASOS_INICIO`). */
type Paso = 'empresa' | 'series' | 'certificado' | 'listo';
const INDICE: Record<Paso, number> = { empresa: 1, series: 2, certificado: 3, listo: 4 };

/** Factura: F + 3 letras o números. Boleta: B + 3. Igual que la API. */
const SERIE_FACTURA = /^F[A-Z0-9]{3}$/;
const SERIE_BOLETA = /^B[A-Z0-9]{3}$/;

/**
 * Asistente de inicio, con el mismo marco que crear cuenta (panel oscuro con los pasos a la izquierda): registrar la
 * empresa (obligatorio), crear las series de facturas y boletas y configurar el certificado digital con la clave SOL
 * (estos dos se pueden dejar para después). Se usa para la primera empresa (`/bienvenida/empresa`, adonde `authGuard`
 * lleva a toda cuenta sin empresas, también al volver otro día) y para agregar otra empresa
 * (`/elegir-empresa/nueva`, con `puedeCancelar`). Lo que se deje para después se recuerda en el inicio y en Emitir.
 */
@Component({
  selector: 'app-asistente-inicio',
  imports: [
    ReactiveFormsModule,
    BrandComponent,
    IconComponent,
    PasosInicioComponent,
    EmpresaFormComponent,
    CertificadoComponent,
  ],
  templateUrl: './asistente-inicio.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AsistenteInicioComponent {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificadoApi = inject(CertificadoApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /** De la ruta: agregar otra empresa (se puede volver a la lista de empresas). */
  readonly puedeCancelar = input(false);

  protected readonly paso = signal<Paso>('empresa');
  /** Pasos dejados para después (índices de `TEXTOS_PASOS_INICIO`). */
  private readonly omitidos = signal<number[]>([]);
  protected readonly empresa = signal<EmpresaDetalle | null>(null);
  protected readonly seriesListas = signal(false);
  protected readonly certificadoListo = signal(false);

  protected readonly anio = new Date().getFullYear();
  protected readonly version = environment.appVersion;

  /** Al agregar otra empresa no se muestra el paso de la cuenta (ya existe). */
  private readonly desde = computed(() => (this.puedeCancelar() ? 1 : 0));
  protected readonly pasos = computed(() =>
    pasosInicio(INDICE[this.paso()], this.omitidos(), this.desde()),
  );
  /** "Paso 2 de 4", para la barra de avance en celular y tablet. */
  protected readonly avance = computed(() => {
    const total = TEXTOS_PASOS_INICIO.length - this.desde();
    const actual = Math.min(INDICE[this.paso()], TEXTOS_PASOS_INICIO.length - 1) - this.desde() + 1;
    return { actual, total, titulo: TEXTOS_PASOS_INICIO[Math.min(INDICE[this.paso()], 3)].titulo };
  });

  protected readonly seriesForm = this.fb.nonNullable.group({
    factura: ['F001', [Validators.required, Validators.pattern(SERIE_FACTURA)]],
    boleta: ['B001', [Validators.required, Validators.pattern(SERIE_BOLETA)]],
    ultimoFactura: [0, [Validators.min(0), Validators.max(99999998)]],
    ultimoBoleta: [0, [Validators.min(0), Validators.max(99999998)]],
  });
  protected readonly seriesEnviado = signal(false);
  protected readonly creandoSeries = signal(false);
  protected readonly errorSeries = signal<string | null>(null);
  /** Series que la empresa ya tenía (por ejemplo, si vuelve al paso): no se proponen de nuevo. */
  protected readonly seriesExistentes = signal<string[]>([]);

  /** La empresa quedó registrada (la sesión ya trabaja con ella): pasa a las series. */
  protected alRegistrar(empresa: EmpresaDetalle): void {
    this.empresa.set(empresa);
    this.irA('series');
  }

  protected irA(paso: Paso): void {
    this.paso.set(paso);
    if (paso === 'series') {
      this.revisarSeries();
    }
    window.scrollTo({ top: 0 });
  }

  /** Deja el paso actual para después y pasa al siguiente. */
  protected omitir(): void {
    const actual = this.paso();
    this.omitidos.update((o) => [...o.filter((i) => i !== INDICE[actual]), INDICE[actual]]);
    this.irA(actual === 'series' ? 'certificado' : 'listo');
  }

  protected errorSerie(
    campo: 'factura' | 'boleta' | 'ultimoFactura' | 'ultimoBoleta',
  ): string | null {
    return errorCampo(this.seriesForm.controls[campo], this.seriesEnviado(), {
      required: 'Escribe el código de la serie.',
      pattern:
        campo === 'factura'
          ? 'Empieza con F y tiene 4 caracteres. Ejemplo: F001.'
          : 'Empieza con B y tiene 4 caracteres. Ejemplo: B001.',
      min: 'No puede ser negativo.',
      max: 'Número demasiado grande.',
    });
  }

  /** Pasa a mayúsculas mientras se escribe el código de la serie. */
  protected mayusculas(campo: 'factura' | 'boleta'): void {
    const control = this.seriesForm.controls[campo];
    const valor = control.value.toUpperCase().replace(/\s/g, '');
    if (valor !== control.value) {
      control.setValue(valor);
    }
  }

  protected async crearSeries(): Promise<void> {
    this.seriesEnviado.set(true);
    this.errorSeries.set(null);
    const existentes = this.seriesExistentes();
    const v = this.seriesForm.getRawValue();
    const nuevas = [
      { tipoDocumento: '01', codigo: v.factura, ultimoNumero: Number(v.ultimoFactura) || 0 },
      { tipoDocumento: '03', codigo: v.boleta, ultimoNumero: Number(v.ultimoBoleta) || 0 },
    ].filter((s) => !existentes.includes(s.tipoDocumento));
    if (this.seriesForm.invalid || this.creandoSeries()) {
      return;
    }
    if (nuevas.length === 0) {
      this.irA('certificado');
      return;
    }
    const ok = await this.confirm.preguntar({
      titulo: '¿Crear las series?',
      mensaje: `Se crearán ${nuevas.map((s) => s.codigo).join(' y ')}. Después ya no podrás cambiar sus códigos.`,
      aceptar: 'Sí, crear',
    });
    if (!ok) return;
    this.creandoSeries.set(true);
    try {
      for (const serie of nuevas) {
        await firstValueFrom(this.seriesApi.crear(serie));
        this.seriesExistentes.update((e) => [...e, serie.tipoDocumento]);
      }
      this.seriesListas.set(true);
      this.omitidos.update((o) => o.filter((i) => i !== INDICE.series));
      this.toast.mostrar('Series creadas.', 'ok');
      this.irA('certificado');
    } catch (error) {
      if (!aplicarErroresApi(this.seriesForm, error)) {
        this.errorSeries.set(mensajeDeError(error, 'No pudimos crear las series.'));
      }
    } finally {
      this.creandoSeries.set(false);
    }
  }

  protected alGuardarCertificado(): void {
    this.certificadoListo.set(true);
    this.omitidos.update((o) => o.filter((i) => i !== INDICE.certificado));
    this.irA('listo');
  }

  protected terminar(destino: '/inicio' | '/ventas/emitir'): void {
    void this.router.navigateByUrl(destino);
  }

  protected volverAEmpresas(): void {
    void this.router.navigateByUrl('/elegir-empresa');
  }

  protected cerrarSesion(): void {
    this.auth.cerrarSesion();
  }

  protected readonly puedeEmitir = computed(() => this.seriesListas() && this.certificadoListo());

  /** Al llegar a las series, mira si la empresa ya tiene alguna activa de factura o boleta. */
  private revisarSeries(): void {
    this.seriesApi.listar().subscribe({
      next: (series) => {
        const activos = series.filter((s) => s.activo);
        const tipos = [...new Set(activos.map((s) => s.tipoDocumento))];
        this.seriesExistentes.set(tipos.filter((t) => t === '01' || t === '03'));
        this.seriesListas.set(tipos.includes('01') && tipos.includes('03'));
      },
      error: () => this.seriesExistentes.set([]),
    });
    this.certificadoApi.obtener().subscribe({
      next: (c) => this.certificadoListo.set(c.configurada),
      error: () => this.certificadoListo.set(false),
    });
  }
}
