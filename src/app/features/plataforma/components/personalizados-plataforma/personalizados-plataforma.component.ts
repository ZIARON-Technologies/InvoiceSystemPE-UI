import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { PERMISOS_PLATAFORMA } from '../../../../core/models/permisos';
import { CicloFacturacion } from '../../../../core/services/api/contratacion.api';
import {
  PlanComercial,
  PlataformaComercialApi,
  SolicitudPersonalizadaPlataforma,
} from '../../../../core/services/api/plataforma-comercial.api';
import { AccesoPlataformaService } from '../../../../core/services/plataforma/acceso-plataforma.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { aplicarErroresApi, errorCampo } from '../../../../core/utils/formularios';
import { formatearNumero, leerNumero } from '../../../../core/utils/numeros';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

const LIMITE = 20;

/** Entero o null desde un campo de texto. */
const entero = (valor: string): number | null => {
  const n = leerNumero(valor);
  return n === null ? null : Math.trunc(n);
};

/**
 * Solicitudes de plan a medida: cada una muestra lo que pidió la cuenta y su propuesta vigente. Proponer publica una
 * versión nueva (la anterior queda reemplazada); cerrar termina la solicitud con un motivo. Aceptar y pagar lo hace el
 * cliente desde "Plan y suscripción".
 */
@Component({
  selector: 'app-personalizados-plataforma',
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    DatePickerComponent,
    IconComponent,
    ModalComponent,
  ],
  template: `
    <section class="ui-card" aria-labelledby="pers-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="package" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="pers-titulo">Solicitudes de plan a medida</h2>
          <div class="ui-card-subtitle">
            Lo que pidió cada cuenta y la propuesta que tiene vigente.
          </div>
        </div>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      }
      @for (s of solicitudes(); track s.solicitud.id) {
        <article
          class="flex flex-col gap-2 border-b border-line p-[1.15rem] md:flex-row md:items-start"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ s.cuenta }}</strong>
              <span class="ui-status is-info">{{ s.estado }}</span>
              <span class="text-xs text-dim">{{
                s.solicitud.solicitadoEl | date: 'dd/MM/yyyy'
              }}</span>
            </div>
            <p class="m-0 text-sm">
              Pide {{ s.solicitud.empresas }} empresas, {{ s.solicitud.usuarios }} usuarios,
              {{ s.solicitud.comprobantesMensuales }} comprobantes al mes{{
                s.solicitud.requiereApi ? ' y API' : ''
              }}.
            </p>
            @if (s.solicitud.detalle) {
              <p class="m-0 text-sm break-words text-muted">“{{ s.solicitud.detalle }}”</p>
            }
            @if (s.propuestaVigente; as p) {
              <p class="m-0 text-sm">
                Propuesta v{{ p.version }}: {{ p.moneda }} {{ p.precio | number: '1.2-2' }}
                {{ p.ciclo === 'Anual' ? 'al año' : 'al mes' }} sobre {{ p.nombrePlanBase }}, vence
                {{ p.venceEl | date: 'dd/MM/yyyy' }}{{ p.aceptadoEl ? ' · aceptada' : '' }}
              </p>
            }
            @if (s.solicitud.motivoCierre) {
              <p class="m-0 text-sm text-muted">Cerrada: {{ s.solicitud.motivoCierre }}</p>
            }
          </div>
          @if (puedeConfigurar() && abierta(s)) {
            <div class="flex shrink-0 gap-2">
              <button
                class="ui-btn ui-btn-primary ui-btn-sm"
                type="button"
                (click)="abrirPropuesta(s)"
              >
                {{ s.propuestaVigente ? 'Nueva versión' : 'Proponer' }}
              </button>
              <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="abrirCierre(s)">
                Cerrar
              </button>
            </div>
          }
        </article>
      } @empty {
        <div class="ui-empty">No hay solicitudes.</div>
      }
      @if (hayMas()) {
        <div class="ui-pager">
          <span></span>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="cargar(true)">
            Ver más antiguas
          </button>
        </div>
      }
    </section>

    <app-modal
      [(abierto)]="modalPropuesta"
      titulo="Propuesta de plan a medida"
      subtitulo="Deja vacío un límite para que sea ilimitado. El cliente la verá y podrá aceptarla hasta su vencimiento."
      ancho="lg"
    >
      <form
        class="grid gap-3 sm:grid-cols-2"
        [formGroup]="form"
        (ngSubmit)="proponer()"
        id="form-propuesta"
      >
        <div class="ui-field">
          <label class="ui-label" for="pp-base">Plan base</label>
          <select id="pp-base" class="ui-select" formControlName="codigoPlanBase">
            @for (p of planesPago(); track p.codigo) {
              <option [value]="p.codigo">{{ p.nombre }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-ciclo">Ciclo</label>
          <select id="pp-ciclo" class="ui-select" formControlName="ciclo">
            <option value="Mensual">Mensual</option>
            <option value="Anual">Anual</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-precio">Precio (S/)</label>
          <input
            id="pp-precio"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="precio"
            (blur)="form.controls.precio.setValue(formatear(form.controls.precio.value))"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-renov">Precio de renovación (opcional)</label>
          <input
            id="pp-renov"
            class="ui-input text-right"
            inputmode="decimal"
            formControlName="precioRenovacion"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-emp">Empresas</label>
          <input id="pp-emp" class="ui-input" inputmode="numeric" formControlName="maxEmpresas" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-usu">Usuarios</label>
          <input id="pp-usu" class="ui-input" inputmode="numeric" formControlName="maxUsuarios" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-cpe">Comprobantes por mes</label>
          <input
            id="pp-cpe"
            class="ui-input"
            inputmode="numeric"
            formControlName="maxComprobantes"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pp-vence">Vence</label>
          <app-date-picker
            inputId="pp-vence"
            formControlName="venceEl"
            [minDate]="hoy"
            [clearable]="false"
          />
        </div>
        <label class="ui-check sm:col-span-2"
          ><input type="checkbox" formControlName="permiteApi" />Incluye API pública</label
        >
        <div class="ui-field sm:col-span-2">
          <label class="ui-label" for="pp-cond">Condiciones</label>
          <textarea
            id="pp-cond"
            class="ui-input min-h-24"
            maxlength="2000"
            formControlName="condiciones"
            [class.is-invalid]="err('condiciones')"
          ></textarea>
          @if (err('condiciones'); as m) {
            <p class="ui-field-error">{{ m }}</p>
          }
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err sm:col-span-2" role="alert">{{ e }}</div>
        }
      </form>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalPropuesta.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-propuesta"
          [disabled]="ocupado()"
        >
          <app-icon name="send" [size]="16" />Publicar propuesta
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(abierto)]="modalCierre"
      titulo="Cerrar la solicitud"
      subtitulo="El cliente verá el motivo."
    >
      <div class="ui-field">
        <label class="ui-label" for="pp-motivo">Motivo</label>
        <textarea id="pp-motivo" class="ui-input min-h-20" maxlength="500" #motivo></textarea>
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalCierre.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="ocupado()"
          (click)="cerrar(motivo.value)"
        >
          Cerrar solicitud
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalizadosPlataformaComponent {
  private readonly api = inject(PlataformaComercialApi);
  private readonly acceso = inject(AccesoPlataformaService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly hoy = hoyPeru();
  protected readonly solicitudes = signal<SolicitudPersonalizadaPlataforma[]>([]);
  protected readonly hayMas = signal(false);
  protected readonly planes = signal<PlanComercial[]>([]);
  protected readonly planesPago = computed(() => this.planes().filter((p) => p.precioMensual > 0));
  protected readonly puedeConfigurar = computed(() =>
    this.acceso.permisos().has(PERMISOS_PLATAFORMA.pagosConfigurar),
  );
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly enviado = signal(false);
  protected readonly modalPropuesta = signal(false);
  protected readonly modalCierre = signal(false);
  private seleccion: SolicitudPersonalizadaPlataforma | null = null;

  protected readonly form = inject(NonNullableFormBuilder).group({
    codigoPlanBase: [''],
    ciclo: ['Mensual' as CicloFacturacion],
    precio: ['0.00'],
    precioRenovacion: [''],
    maxEmpresas: [''],
    maxUsuarios: [''],
    maxComprobantes: [''],
    permiteApi: [false],
    venceEl: [sumarDias(this.hoy, 15)],
    condiciones: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  constructor() {
    this.cargar(false);
    this.api.planes().subscribe({ next: (p) => this.planes.set(p) });
  }

  protected formatear(valor: string): string {
    return formatearNumero(valor);
  }

  protected err(campo: 'condiciones'): string | null {
    return errorCampo(this.form.controls[campo], this.enviado(), {
      required: 'Escribe las condiciones que verá el cliente.',
    });
  }

  protected abierta(s: SolicitudPersonalizadaPlataforma): boolean {
    return !s.solicitud.cerradaEl && !s.solicitud.retiradaEl && !s.propuestaVigente?.aceptadoEl;
  }

  protected cargar(mas: boolean): void {
    const lista = this.solicitudes();
    const antesDe = mas && lista.length ? lista[lista.length - 1].solicitud.cursor : 0;
    this.api.personalizados(antesDe, LIMITE).subscribe({
      next: (v) => {
        this.solicitudes.set(mas ? [...lista, ...v] : v);
        this.hayMas.set(v.length === LIMITE);
      },
      error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar las solicitudes.')),
    });
  }

  protected abrirPropuesta(s: SolicitudPersonalizadaPlataforma): void {
    this.seleccion = s;
    const base = s.propuestaVigente?.codigoPlanBase ?? this.planesPago()[0]?.codigo ?? '';
    this.form.reset({
      codigoPlanBase: base,
      ciclo: s.propuestaVigente?.ciclo ?? 'Mensual',
      precio: formatearNumero(s.propuestaVigente?.precio ?? 0),
      precioRenovacion: s.propuestaVigente?.precioRenovacion?.toString() ?? '',
      maxEmpresas: String(s.solicitud.empresas),
      maxUsuarios: String(s.solicitud.usuarios),
      maxComprobantes: String(s.solicitud.comprobantesMensuales),
      permiteApi: s.solicitud.requiereApi,
      venceEl: sumarDias(this.hoy, 15),
      condiciones: s.propuestaVigente?.condiciones ?? '',
    });
    this.enviado.set(false);
    this.errorModal.set(null);
    this.modalPropuesta.set(true);
  }

  protected async proponer(): Promise<void> {
    const s = this.seleccion;
    this.enviado.set(true);
    const f = this.form.getRawValue();
    const precio = leerNumero(f.precio);
    if (!s || this.form.invalid || precio === null || precio <= 0 || !f.codigoPlanBase) {
      this.errorModal.set('Revisa el plan base, un precio mayor que cero y las condiciones.');
      return;
    }
    const ok = await this.confirm.preguntar({
      titulo: '¿Publicar la propuesta?',
      mensaje: `${s.cuenta} verá S/ ${precio.toFixed(2)} ${f.ciclo === 'Anual' ? 'al año' : 'al mes'} hasta el ${f.venceEl.split('-').reverse().join('/')}. Una propuesta anterior queda reemplazada.`,
      aceptar: 'Sí, publicar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api
      .proponer(s.solicitud.id, {
        precio,
        moneda: 'PEN',
        ciclo: f.ciclo,
        maxEmpresas: entero(f.maxEmpresas),
        maxUsuarios: entero(f.maxUsuarios),
        maxComprobantes: entero(f.maxComprobantes),
        permiteApi: f.permiteApi,
        condiciones: f.condiciones.trim(),
        // Fin del día elegido en hora de Perú.
        venceEl: `${sumarDias(f.venceEl, 1)}T04:59:59Z`,
        codigoPlanBase: f.codigoPlanBase,
        precioRenovacion: leerNumero(f.precioRenovacion),
      })
      .subscribe({
        next: () => {
          this.ocupado.set(false);
          this.modalPropuesta.set(false);
          this.toast.mostrar('Propuesta publicada.', 'ok');
          this.cargar(false);
        },
        error: (e) => {
          this.ocupado.set(false);
          if (!aplicarErroresApi(this.form, e)) {
            this.errorModal.set(mensajeDeError(e, 'No se pudo publicar.'));
          }
        },
      });
  }

  protected abrirCierre(s: SolicitudPersonalizadaPlataforma): void {
    this.seleccion = s;
    this.modalCierre.set(true);
  }

  protected async cerrar(motivo: string): Promise<void> {
    const s = this.seleccion;
    if (!s) return;
    if (!motivo.trim()) {
      this.toast.mostrar('Escribe el motivo.', 'err');
      return;
    }
    const ok = await this.confirm.preguntar({
      titulo: '¿Cerrar la solicitud?',
      mensaje: `La solicitud de ${s.cuenta} se cerrará y ya no podrá aceptar propuestas.`,
      aceptar: 'Sí, cerrar',
      peligro: true,
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api.cerrarSolicitud(s.solicitud.id, motivo.trim()).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.modalCierre.set(false);
        this.toast.mostrar('Solicitud cerrada.', 'ok');
        this.cargar(false);
      },
      error: (e) => {
        this.ocupado.set(false);
        this.toast.mostrar(mensajeDeError(e), 'err');
      },
    });
  }
}
