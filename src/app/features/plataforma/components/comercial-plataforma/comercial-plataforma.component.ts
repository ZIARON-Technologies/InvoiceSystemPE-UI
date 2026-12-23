import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PERMISOS_PLATAFORMA } from '../../../../core/models/permisos';
import {
  Cupon,
  DestinoTransferencia,
  EntidadFinanciera,
  PlanComercial,
  PlataformaComercialApi,
} from '../../../../core/services/api/plataforma-comercial.api';
import { AccesoPlataformaService } from '../../../../core/services/plataforma/acceso-plataforma.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { formatearNumero, leerNumero } from '../../../../core/utils/numeros';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

type Pestana = 'planes' | 'cupones' | 'destinos' | 'entidades';

/** Inicio del día en Perú (UTC−5) expresado en UTC. */
const inicioDiaUtc = (fecha: string) => `${fecha}T05:00:00Z`;
/** Fin del día en Perú expresado en UTC. */
const finDiaUtc = (fecha: string) => `${sumarDias(fecha, 1)}T04:59:59Z`;
/** Entero o null desde un campo de texto. */
const entero = (valor: string): number | null => {
  const n = leerNumero(valor);
  return n === null ? null : Math.trunc(n);
};

/**
 * Configuración comercial: planes y beneficios, cupones, cuentas de destino para transferencias y entidades
 * financieras. Ver exige `plataforma.pagos.consultar`; cambiar, `plataforma.pagos.configurar`. Cada cambio se confirma,
 * se audita y respeta la versión del plan para no pisar el cambio de otro operador.
 */
@Component({
  selector: 'app-comercial-plataforma',
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './comercial-plataforma.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComercialPlataformaComponent {
  private readonly api = inject(PlataformaComercialApi);
  private readonly acceso = inject(AccesoPlataformaService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly hoy = hoyPeru();
  protected readonly pestana = signal<Pestana>('planes');
  protected readonly puedeConfigurar = computed(() =>
    this.acceso.permisos().has(PERMISOS_PLATAFORMA.pagosConfigurar),
  );
  protected readonly planes = signal<PlanComercial[]>([]);
  protected readonly cupones = signal<Cupon[]>([]);
  protected readonly destinos = signal<DestinoTransferencia[]>([]);
  protected readonly entidades = signal<EntidadFinanciera[]>([]);
  protected readonly entidadesActivas = computed(() => this.entidades().filter((e) => e.activa));
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly enviado = signal(false);

  // Plan
  protected readonly modalPlan = signal(false);
  private plan: PlanComercial | null = null;
  protected readonly formPlan = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    descripcion: ['', Validators.maxLength(500)],
    precioMensual: ['0.00'],
    precioAnual: ['0.00'],
    maxEmpresas: [''],
    maxUsuarios: [''],
    maxComprobantesMes: [''],
    permiteApi: [false],
    activo: [true],
    beneficios: [''],
  });

  // Cupón
  protected readonly modalCupon = signal(false);
  protected readonly formCupon = this.fb.group({
    codigo: ['', [Validators.required, Validators.maxLength(40)]],
    porcentaje: ['', Validators.required],
    vigenteDesde: [this.hoy, Validators.required],
    vigenteHasta: [''],
    duracionTipo: ['meses' as 'meses' | 'dias' | 'siempre'],
    duracion: ['1'],
    maxUsos: [''],
    codigoPlan: [''],
  });

  // Destino
  protected readonly modalDestino = signal(false);
  protected readonly formDestino = this.fb.group({
    codigoEntidad: ['', Validators.required],
    titular: ['', [Validators.required, Validators.maxLength(150)]],
    numeroCuenta: ['', [Validators.required, Validators.maxLength(30)]],
    cci: ['', Validators.pattern(/^\d{20}$/)],
  });

  // Entidad
  protected readonly modalEntidad = signal(false);
  protected readonly entidadEditada = signal<EntidadFinanciera | null>(null);
  protected readonly formEntidad = this.fb.group({
    codigo: ['', [Validators.required, Validators.maxLength(20)]],
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    activa: [true],
  });

  constructor() {
    this.cargar();
  }

  protected cambiar(pestana: Pestana): void {
    this.pestana.set(pestana);
    this.cargar();
  }

  protected err(form: 'plan' | 'cupon' | 'destino' | 'entidad', campo: string): string | null {
    const grupos: Record<typeof form, FormGroup> = {
      plan: this.formPlan,
      cupon: this.formCupon,
      destino: this.formDestino,
      entidad: this.formEntidad,
    };
    const control = grupos[form].get(campo);
    return control
      ? errorCampo(control, this.enviado(), {
          required: 'Completa este campo.',
          maxlength: 'Es demasiado largo.',
          pattern: 'Revisa el formato.',
        })
      : null;
  }

  protected formatear(control: { setValue(v: string): void; value: string }): void {
    control.setValue(formatearNumero(control.value));
  }

  private cargar(): void {
    this.error.set(null);
    const error = (e: unknown) => this.error.set(mensajeDeError(e, 'No pudimos cargar los datos.'));
    switch (this.pestana()) {
      case 'planes':
        this.api.planes().subscribe({ next: (v) => this.planes.set(v), error });
        break;
      case 'cupones':
        this.api.cupones().subscribe({ next: (v) => this.cupones.set(v), error });
        if (this.planes().length === 0) {
          this.api.planes().subscribe({ next: (v) => this.planes.set(v) });
        }
        break;
      case 'destinos':
        this.api.destinos().subscribe({ next: (v) => this.destinos.set(v), error });
        this.api.entidades().subscribe({ next: (v) => this.entidades.set(v) });
        break;
      case 'entidades':
        this.api.entidades().subscribe({ next: (v) => this.entidades.set(v), error });
        break;
    }
  }

  private abrir(modal: { set(v: boolean): void }): void {
    this.enviado.set(false);
    this.errorModal.set(null);
    modal.set(true);
  }

  private terminar(modal: { set(v: boolean): void }, mensaje: string): void {
    this.ocupado.set(false);
    modal.set(false);
    this.toast.mostrar(mensaje, 'ok');
    this.cargar();
  }

  private fallo(form: FormGroup, e: unknown): void {
    this.ocupado.set(false);
    if (!aplicarErroresApi(form, e)) {
      this.errorModal.set(mensajeDeError(e, 'No se pudo guardar.'));
    }
  }

  // ---------- Planes ----------
  protected editarPlan(p: PlanComercial): void {
    this.plan = p;
    this.formPlan.reset({
      nombre: p.nombre,
      descripcion: p.descripcion ?? '',
      precioMensual: formatearNumero(p.precioMensual),
      precioAnual: formatearNumero(p.precioAnual),
      maxEmpresas: p.maxEmpresas?.toString() ?? '',
      maxUsuarios: p.maxUsuarios?.toString() ?? '',
      maxComprobantesMes: p.maxComprobantesMes?.toString() ?? '',
      permiteApi: p.permiteApi,
      activo: p.activo,
      beneficios: p.beneficios.join('\n'),
    });
    this.abrir(this.modalPlan);
  }

  protected async guardarPlan(): Promise<void> {
    const p = this.plan;
    this.enviado.set(true);
    if (!p || this.formPlan.invalid) return;
    const f = this.formPlan.getRawValue();
    const beneficios = f.beneficios
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);
    const ok = await this.confirm.preguntar({
      titulo: `¿Guardar el plan ${f.nombre}?`,
      mensaje:
        'Las órdenes y períodos ya contratados conservan sus condiciones; el cambio vale para nuevas contrataciones.',
      aceptar: 'Sí, guardar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api
      .actualizarPlan(p.codigo, {
        nombre: f.nombre.trim(),
        descripcion: f.descripcion.trim(),
        precioMensual: leerNumero(f.precioMensual) ?? 0,
        precioAnual: leerNumero(f.precioAnual) ?? 0,
        maxEmpresas: entero(f.maxEmpresas),
        maxUsuarios: entero(f.maxUsuarios),
        maxComprobantesMes: entero(f.maxComprobantesMes),
        permiteApi: f.permiteApi,
        activo: f.activo,
        versionEsperada: p.version,
      })
      .subscribe({
        next: () => {
          if (beneficios.join('\n') === p.beneficios.join('\n')) {
            this.terminar(this.modalPlan, 'Plan guardado.');
            return;
          }
          // Guardar el plan cambia su versión: se lee la nueva antes de reemplazar los beneficios.
          this.api.planes().subscribe({
            next: (planes) => {
              const version = planes.find((x) => x.codigo === p.codigo)?.version ?? null;
              this.api.actualizarBeneficios(p.codigo, beneficios, version).subscribe({
                next: () => this.terminar(this.modalPlan, 'Plan y beneficios guardados.'),
                error: (e) => this.fallo(this.formPlan, e),
              });
            },
            error: (e) => this.fallo(this.formPlan, e),
          });
        },
        error: (e) => this.fallo(this.formPlan, e),
      });
  }

  // ---------- Cupones ----------
  protected nuevoCupon(): void {
    this.formCupon.reset();
    this.abrir(this.modalCupon);
  }

  protected async guardarCupon(): Promise<void> {
    this.enviado.set(true);
    const f = this.formCupon.getRawValue();
    const porcentaje = leerNumero(f.porcentaje);
    if (this.formCupon.invalid || porcentaje === null || porcentaje <= 0 || porcentaje > 100) {
      this.errorModal.set('Revisa el código y un porcentaje entre 0 y 100.');
      return;
    }
    const duracion = f.duracionTipo === 'siempre' ? null : entero(f.duracion);
    const ok = await this.confirm.preguntar({
      titulo: `¿Crear el cupón ${f.codigo.trim().toUpperCase()}?`,
      mensaje: `Descuento de ${porcentaje}% ${
        f.duracionTipo === 'siempre'
          ? 'mientras dure la suscripción'
          : `por ${duracion} ${f.duracionTipo === 'meses' ? 'mes(es)' : 'día(s)'}`
      }${f.codigoPlan ? ` en el plan ${f.codigoPlan}` : ''}.`,
      aceptar: 'Sí, crear',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api
      .crearCupon({
        codigo: f.codigo.trim().toUpperCase(),
        porcentaje,
        vigenteDesde: inicioDiaUtc(f.vigenteDesde),
        vigenteHasta: f.vigenteHasta ? finDiaUtc(f.vigenteHasta) : null,
        duracionDias: f.duracionTipo === 'dias' ? duracion : null,
        duracionMeses: f.duracionTipo === 'meses' ? duracion : null,
        maxUsos: entero(f.maxUsos),
        codigoPlan: textoONull(f.codigoPlan),
        cuentaIdPublico: null,
      })
      .subscribe({
        next: () => this.terminar(this.modalCupon, 'Cupón creado.'),
        error: (e) => this.fallo(this.formCupon, e),
      });
  }

  protected async desactivarCupon(c: Cupon): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: `¿Desactivar el cupón ${c.codigo}?`,
      mensaje: 'Ya no se podrá usar en nuevas órdenes. Los descuentos ya aplicados se conservan.',
      aceptar: 'Sí, desactivar',
      peligro: true,
    });
    if (!ok) return;
    this.api.desactivarCupon(c.idPublico).subscribe({
      next: () => {
        this.toast.mostrar('Cupón desactivado.', 'ok');
        this.cargar();
      },
      error: (e) => this.toast.mostrar(mensajeDeError(e), 'err'),
    });
  }

  protected duracionCupon(c: Cupon): string {
    if (c.duracionMeses) return `${c.duracionMeses} mes(es)`;
    if (c.duracionDias) return `${c.duracionDias} día(s)`;
    return 'Sin límite';
  }

  // ---------- Destinos ----------
  protected nuevoDestino(): void {
    this.formDestino.reset();
    this.abrir(this.modalDestino);
  }

  protected async guardarDestino(): Promise<void> {
    this.enviado.set(true);
    if (this.formDestino.invalid) return;
    const f = this.formDestino.getRawValue();
    const entidad = this.entidades().find((e) => e.codigo === f.codigoEntidad);
    const ok = await this.confirm.preguntar({
      titulo: '¿Agregar la cuenta de destino?',
      mensaje: `${entidad?.nombre ?? f.codigoEntidad} · ${f.numeroCuenta.trim()} a nombre de ${f.titular.trim()}. Se ofrecerá a los clientes para pagar por transferencia.`,
      aceptar: 'Sí, agregar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api
      .crearDestino({
        codigoEntidad: f.codigoEntidad,
        titular: f.titular.trim(),
        moneda: 'PEN',
        numeroCuenta: f.numeroCuenta.trim(),
        cci: textoONull(f.cci),
      })
      .subscribe({
        next: () => this.terminar(this.modalDestino, 'Cuenta de destino agregada.'),
        error: (e) => this.fallo(this.formDestino, e),
      });
  }

  protected async desactivarDestino(d: DestinoTransferencia): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: '¿Desactivar la cuenta de destino?',
      mensaje: `${d.entidad} · ${d.numeroCuenta}. No se ofrecerá para pagos nuevos; las constancias ya enviadas se pueden revisar.`,
      aceptar: 'Sí, desactivar',
      peligro: true,
    });
    if (!ok) return;
    this.api.desactivarDestino(d.idPublico).subscribe({
      next: () => {
        this.toast.mostrar('Cuenta de destino desactivada.', 'ok');
        this.cargar();
      },
      error: (e) => this.toast.mostrar(mensajeDeError(e), 'err'),
    });
  }

  // ---------- Entidades ----------
  protected nuevaEntidad(): void {
    this.entidadEditada.set(null);
    this.formEntidad.reset();
    this.formEntidad.controls.codigo.enable();
    this.abrir(this.modalEntidad);
  }

  protected editarEntidad(e: EntidadFinanciera): void {
    this.entidadEditada.set(e);
    this.formEntidad.reset({ codigo: e.codigo, nombre: e.nombre, activa: e.activa });
    this.formEntidad.controls.codigo.disable();
    this.abrir(this.modalEntidad);
  }

  protected async guardarEntidad(): Promise<void> {
    this.enviado.set(true);
    if (this.formEntidad.invalid) return;
    const f = this.formEntidad.getRawValue();
    const editada = this.entidadEditada();
    const ok = await this.confirm.preguntar({
      titulo: editada ? `¿Guardar ${f.nombre.trim()}?` : `¿Registrar ${f.nombre.trim()}?`,
      mensaje: editada
        ? 'El código no cambia. Una entidad inactiva no se ofrece para nuevas cuentas de destino.'
        : 'El código no se podrá cambiar después. Evita registrar el mismo banco con otro código.',
      aceptar: 'Sí, guardar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    const peticion = editada
      ? this.api.actualizarEntidad(editada.idPublico, f.nombre.trim(), f.activa)
      : this.api.crearEntidad(f.codigo.trim().toUpperCase(), f.nombre.trim());
    peticion.subscribe({
      next: () => this.terminar(this.modalEntidad, 'Entidad guardada.'),
      error: (e) => this.fallo(this.formEntidad, e),
    });
  }
}
