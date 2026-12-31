import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, FormBuilder } from '@angular/forms';

import { DatosSerie, Serie, TipoSerie, numeroCompleto } from '../../../../core/models/serie.model';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo } from '../../../../core/utils/formularios';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

@Component({
  selector: 'app-series',
  imports: [ReactiveFormsModule, IconComponent, ModalComponent],
  templateUrl: './series.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeriesComponent {
  private readonly api = inject(SeriesApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  protected readonly numeroCompleto = numeroCompleto;
  protected readonly series = signal<Serie[]>([]);
  protected readonly tipos = signal<TipoSerie[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly abierto = signal(false);
  protected readonly guardando = signal(false);
  protected readonly enviado = signal(false);
  /** Ejemplo de código según el tipo: la primera letra la fija SUNAT (F, B, T o V). */
  protected readonly ejemploSerie: Record<string, string> = {
    '01': 'F001',
    '03': 'B001',
    '07': 'F001',
    '08': 'F001',
    '09': 'T001',
    '31': 'V001',
  };
  protected readonly form = this.fb.nonNullable.group({
    tipoDocumento: ['', Validators.required],
    codigo: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{4}$/)]],
    ultimoNumero: [0, [Validators.required, Validators.min(0), Validators.max(99999998)]],
  });

  constructor() {
    this.recargar();
  }

  protected recargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.api.listar().subscribe({
      next: (series) => {
        this.series.set(series);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        this.error.set(mensajeDeError(error, 'No pudimos cargar las series.'));
        this.cargando.set(false);
      },
    });
    this.api.tiposDocumento().subscribe({ next: (tipos) => this.tipos.set(tipos) });
  }

  protected abrir(): void {
    this.form.reset({ tipoDocumento: '', codigo: '', ultimoNumero: 0 });
    this.enviado.set(false);
    this.abierto.set(true);
  }

  protected async guardar(): Promise<void> {
    this.enviado.set(true);
    if (this.form.invalid || this.guardando()) return;
    const valor = this.form.getRawValue();
    const datos: DatosSerie = { ...valor, codigo: valor.codigo.trim().toUpperCase() };
    const confirmado = await this.confirm.preguntar({
      titulo: '¿Crear la serie?',
      mensaje: `Se creará la serie ${datos.codigo}. Después ya no podrás cambiar su código.`,
      aceptar: 'Sí, crear serie',
    });
    if (!confirmado) return;
    this.guardando.set(true);
    this.api.crear(datos).subscribe({
      next: (serie) => {
        this.guardando.set(false);
        this.abierto.set(false);
        const tipo = serie.tipoDocumentoNombre.toLowerCase();
        const siguiente = numeroCompleto(serie.codigo, serie.siguienteNumero);
        this.toast.mostrar(
          serie.ultimoNumero > 0
            ? `Serie ${serie.codigo} creada. Tu próxima ${tipo} será la ${siguiente}.`
            : `Serie ${serie.codigo} creada. Tu primera ${tipo} será la ${siguiente}.`,
          'ok',
        );
        this.recargar();
      },
      error: (error: unknown) => {
        this.guardando.set(false);
        if (!aplicarErroresApi(this.form, error)) this.toast.mostrar(mensajeDeError(error), 'err');
      },
    });
  }

  protected alternar(serie: Serie): void {
    this.api.cambiarEstado(serie, !serie.activo).subscribe({
      next: (actualizada) => {
        this.series.update((items) =>
          items.map((s) =>
            s.codigo === actualizada.codigo && s.tipoDocumento === actualizada.tipoDocumento
              ? actualizada
              : s,
          ),
        );
        this.toast.mostrar(
          actualizada.activo
            ? `Serie ${actualizada.codigo} activada.`
            : `Serie ${actualizada.codigo} desactivada.`,
          'ok',
        );
      },
      error: (error: unknown) => this.toast.mostrar(mensajeDeError(error), 'err'),
    });
  }

  protected errorCampo(nombre: 'tipoDocumento' | 'codigo' | 'ultimoNumero'): string | null {
    return errorCampo(this.form.controls[nombre], this.enviado(), {
      required: 'Este dato es obligatorio.',
      pattern: 'Escribe cuatro letras o números.',
      min: 'Debe ser 0 o mayor.',
      max: 'El número es demasiado alto.',
    });
  }
}
