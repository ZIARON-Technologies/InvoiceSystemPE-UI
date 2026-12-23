import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ContratacionApi } from '../../../../core/services/api/contratacion.api';
import { PlanDisponible } from '../../../../core/services/api/suscripcion.api';
import {
  PropuestaPersonalizada,
  SolicitudPersonalizada,
} from '../../../../core/services/api/plataforma-comercial.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { nuevaClaveIdempotencia } from '../../../../core/utils/claves';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { aplicarErroresApi, errorCampo, textoONull } from '../../../../core/utils/formularios';
import { leerNumero } from '../../../../core/utils/numeros';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Solicitud del titular con su propuesta vigente (si ZIARON ya respondió). */
interface Fila {
  solicitud: SolicitudPersonalizada;
  propuesta: PropuestaPersonalizada | null;
}

/**
 * "Plan a tu medida": el titular pide límites distintos a los del catálogo, ve la propuesta que le envían y, si la
 * acepta, se crea una orden que paga como cualquier otra (aparece en "Mis órdenes"). Aceptar no cobra ni activa nada.
 */
@Component({
  selector: 'app-plan-a-medida',
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, IconComponent, ModalComponent],
  template: `
    <section class="ui-card" aria-labelledby="medida-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="package" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="medida-titulo">¿Necesitas otro plan?</h2>
          <div class="ui-card-subtitle">
            Cuéntanos cuántas empresas, usuarios y comprobantes necesitas y te enviaremos una
            propuesta.
          </div>
        </div>
        <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="abrir()">
          <app-icon name="plus" [size]="15" />Solicitar
        </button>
      </div>
      @if (error(); as e) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        </div>
      }
      @for (f of filas(); track f.solicitud.id) {
        <article
          class="flex flex-col gap-2 border-b border-line p-[1.15rem] last:border-b-0 md:flex-row"
        >
          <div class="min-w-0 flex-1 text-sm">
            <div class="font-medium">
              Pediste {{ f.solicitud.empresas }} empresas, {{ f.solicitud.usuarios }} usuarios y
              {{ f.solicitud.comprobantesMensuales }} comprobantes al mes{{
                f.solicitud.requiereApi ? ', con API' : ''
              }}
            </div>
            <div class="text-xs text-dim">{{ f.solicitud.solicitadoEl | date: 'dd/MM/yyyy' }}</div>
            @if (f.solicitud.cerradaEl) {
              <p class="m-0 text-muted">Cerrada: {{ f.solicitud.motivoCierre }}</p>
            } @else if (f.solicitud.retiradaEl) {
              <p class="m-0 text-muted">La retiraste.</p>
            } @else if (f.propuesta; as p) {
              <p class="m-0">
                Te proponemos <strong>S/ {{ p.precio | number: '1.2-2' }}</strong>
                {{ p.ciclo === 'Anual' ? 'al año' : 'al mes' }}:
                {{ p.maxEmpresas ?? 'empresas ilimitadas' }} {{ p.maxEmpresas ? 'empresas' : '' }},
                {{ p.maxUsuarios ?? 'usuarios ilimitados' }} {{ p.maxUsuarios ? 'usuarios' : '' }},
                {{ p.maxComprobantes ?? 'comprobantes ilimitados' }}
                {{ p.maxComprobantes ? 'comprobantes al mes' : ''
                }}{{ p.permiteApi ? ', con API' : '' }}. Válida hasta el
                {{ p.venceEl | date: 'dd/MM/yyyy' }}.
              </p>
              <p class="m-0 break-words whitespace-pre-line text-muted">{{ p.condiciones }}</p>
            } @else {
              <p class="m-0 text-muted">Estamos preparando tu propuesta.</p>
            }
          </div>
          @if (!f.solicitud.cerradaEl && !f.solicitud.retiradaEl) {
            <div class="flex shrink-0 flex-wrap gap-2">
              @if (f.propuesta; as p) {
                <button
                  class="ui-btn ui-btn-primary ui-btn-sm"
                  type="button"
                  [disabled]="ocupado()"
                  (click)="aceptar(p)"
                >
                  {{ p.aceptadoEl ? 'Crear la orden' : 'Aceptar propuesta' }}
                </button>
              }
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="ocupado()"
                (click)="retirar(f)"
              >
                Retirar
              </button>
            </div>
          }
        </article>
      }
    </section>

    <app-modal
      [(abierto)]="modal"
      titulo="Solicitar un plan a medida"
      subtitulo="Sin compromiso: solo te enviaremos una propuesta."
    >
      <form
        class="grid gap-3 sm:grid-cols-3"
        [formGroup]="form"
        (ngSubmit)="solicitar()"
        id="form-medida"
      >
        <div class="ui-field">
          <label class="ui-label" for="me-emp">Empresas</label>
          <input id="me-emp" class="ui-input" inputmode="numeric" formControlName="empresas" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-usu">Usuarios</label>
          <input id="me-usu" class="ui-input" inputmode="numeric" formControlName="usuarios" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="me-cpe">Comprobantes al mes (aprox.)</label>
          <input id="me-cpe" class="ui-input" inputmode="numeric" formControlName="comprobantes" />
        </div>
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="ilimitados" />Vendo mucho: necesito comprobantes
          ilimitados</label
        >
        <label class="ui-check sm:col-span-3"
          ><input type="checkbox" formControlName="requiereApi" />Necesito la API para integrar mi
          sistema</label
        >
        <div
          class="rounded-xl border p-3 sm:col-span-3"
          aria-live="polite"
          [class.border-primary]="sugerido()"
          [class.bg-primary-soft]="sugerido()"
          [class.border-line]="!sugerido()"
        >
          @if (sugerido(); as p) {
            <p class="m-0 text-sm text-muted">Con lo que necesitas te sirve</p>
            <div class="flex flex-wrap items-center gap-3">
              <strong class="flex-1 text-lg">{{ p.nombre }}</strong>
              <span class="font-display text-lg font-semibold"
                >S/ {{ p.precioMensual | number: '1.2-2' }} al mes</span
              >
              <button
                class="ui-btn ui-btn-primary ui-btn-sm max-sm:w-full"
                type="button"
                (click)="elegirSugerido(p)"
              >
                Elegir este plan
              </button>
            </div>
            <p class="m-0 mt-1 text-xs text-muted">
              {{ p.maxEmpresas ?? 'Sin límite de' }} empresas ·
              {{ p.maxUsuarios ?? 'sin límite de' }} usuarios ·
              @if (p.maxComprobantesMes) {
                {{ p.maxComprobantesMes }} comprobantes al mes
              } @else {
                comprobantes ilimitados
              }
              {{ p.permiteApi ? '· con API' : '' }}
            </p>
          } @else {
            <p class="m-0 text-sm">
              <strong>Ningún plan publicado cubre lo que necesitas.</strong> Envíanos la solicitud y
              te respondemos a la brevedad con una propuesta a tu medida.
            </p>
          }
        </div>
        <div class="ui-field sm:col-span-3">
          <label class="ui-label" for="me-det">Algo más que debamos saber (opcional)</label>
          <textarea
            id="me-det"
            class="ui-input min-h-20"
            maxlength="960"
            formControlName="detalle"
          ></textarea>
          @if (errorDetalle(); as m) {
            <p class="ui-field-error">{{ m }}</p>
          }
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err sm:col-span-3" role="alert">{{ e }}</div>
        }
      </form>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="submit"
          form="form-medida"
          [disabled]="ocupado()"
        >
          <app-icon name="send" [size]="16" />Enviar solicitud
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanAMedidaComponent {
  private readonly api = inject(ContratacionApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /** Planes publicados, para sugerir el que cubre lo que pide el cliente. */
  readonly planes = input<PlanDisponible[]>([]);
  /** Código del plan actual: no se sugiere. */
  readonly planActual = input<string | null>(null);
  /** Se creó una orden: la lista de órdenes debe recargarse. */
  readonly ordenCreada = output<void>();
  /** El cliente prefiere un plan publicado: la página abre su contratación. */
  readonly elegirPlan = output<string>();

  protected readonly filas = signal<Fila[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly modal = signal(false);
  private readonly enviado = signal(false);
  private clave = nuevaClaveIdempotencia();
  /** Una clave por propuesta: repetir tras un corte no crea otra orden. */
  private readonly clavesOrden = new Map<string, string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    empresas: ['1'],
    usuarios: ['1'],
    comprobantes: ['500'],
    ilimitados: [false],
    requiereApi: [false],
    detalle: ['', Validators.maxLength(960)],
  });

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /**
   * El plan publicado más barato que cubre empresas, usuarios, comprobantes y API. Si ninguno alcanza (o pide
   * ilimitado y no hay plan así), no se muestra precio: la solicitud se cotiza a medida.
   */
  protected readonly sugerido = computed(() => {
    const v = this.valores();
    const empresas = leerNumero(String(v.empresas ?? '')) ?? 0;
    const usuarios = leerNumero(String(v.usuarios ?? '')) ?? 0;
    const comprobantes = leerNumero(String(v.comprobantes ?? '')) ?? 0;
    const cubre = (maximo: number | null, necesario: number) =>
      maximo === null || maximo >= necesario;
    return (
      this.planes()
        .filter((p) => p.precioMensual > 0 && p.codigo !== this.planActual())
        .filter(
          (p) =>
            cubre(p.maxEmpresas, empresas) &&
            cubre(p.maxUsuarios, usuarios) &&
            (v.ilimitados
              ? p.maxComprobantesMes === null
              : cubre(p.maxComprobantesMes, comprobantes)) &&
            (!v.requiereApi || p.permiteApi),
        )
        .sort((a, b) => a.precioMensual - b.precioMensual)[0] ?? null
    );
  });

  constructor() {
    this.cargar();
  }

  protected elegirSugerido(p: PlanDisponible): void {
    this.modal.set(false);
    this.elegirPlan.emit(p.codigo);
  }

  protected errorDetalle(): string | null {
    return errorCampo(this.form.controls.detalle, this.enviado(), {
      maxlength: 'Máximo 960 caracteres.',
    });
  }

  private cargar(): void {
    this.api.solicitudesPersonalizadas().subscribe({
      next: (lista) => {
        this.filas.set(lista.map((solicitud) => ({ solicitud, propuesta: null })));
        // La propuesta solo existe en las solicitudes abiertas; 404 = todavía no hay.
        for (const s of lista.filter((x) => !x.cerradaEl && !x.retiradaEl)) {
          this.api.propuestaPersonalizada(s.id).subscribe({
            next: (propuesta) =>
              this.filas.update((filas) =>
                filas.map((f) => (f.solicitud.id === s.id ? { ...f, propuesta } : f)),
              ),
            error: () => undefined,
          });
        }
      },
      error: (e) => this.error.set(mensajeDeError(e, 'No pudimos cargar tus solicitudes.')),
    });
  }

  protected abrir(): void {
    this.form.reset();
    this.enviado.set(false);
    this.errorModal.set(null);
    this.clave = nuevaClaveIdempotencia();
    this.modal.set(true);
  }

  protected async solicitar(): Promise<void> {
    this.enviado.set(true);
    const f = this.form.getRawValue();
    const empresas = leerNumero(f.empresas);
    const usuarios = leerNumero(f.usuarios);
    const comprobantes = leerNumero(f.comprobantes);
    if (this.form.invalid || !empresas || !usuarios || !comprobantes) {
      this.errorModal.set('Escribe cuántas empresas, usuarios y comprobantes necesitas.');
      return;
    }
    const ok = await this.confirm.preguntar({
      titulo: '¿Enviar la solicitud?',
      mensaje: `Pedirás un plan para ${empresas} empresas, ${usuarios} usuarios y ${f.ilimitados ? 'comprobantes ilimitados' : `${comprobantes} comprobantes al mes`}${f.requiereApi ? ', con API' : ''}. No se cobra nada.`,
      aceptar: 'Sí, enviar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api
      .solicitarPersonalizado({
        empresas: Math.trunc(empresas),
        usuarios: Math.trunc(usuarios),
        comprobantesMensuales: Math.trunc(comprobantes),
        requiereApi: f.requiereApi,
        // "Ilimitados" viaja en el detalle: el modelo guarda un número aproximado.
        detalle: textoONull(
          [f.ilimitados ? 'Necesito comprobantes ilimitados.' : '', f.detalle.trim()]
            .filter(Boolean)
            .join(' '),
        ),
        claveIdempotencia: this.clave,
      })
      .subscribe({
        next: () => {
          this.ocupado.set(false);
          this.modal.set(false);
          this.toast.mostrar('Solicitud enviada. Te avisaremos con la propuesta.', 'ok');
          this.cargar();
        },
        error: (e) => {
          this.ocupado.set(false);
          if (!aplicarErroresApi(this.form, e)) {
            this.errorModal.set(mensajeDeError(e, 'No se pudo enviar la solicitud.'));
          }
        },
      });
  }

  protected async retirar(f: Fila): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: '¿Retirar la solicitud?',
      mensaje: 'Ya no podrás aceptar su propuesta. Puedes enviar otra cuando quieras.',
      aceptar: 'Sí, retirar',
      peligro: true,
    });
    if (!ok) return;
    this.api.retirarPersonalizado(f.solicitud.id).subscribe({
      next: () => {
        this.toast.mostrar('Solicitud retirada.', 'ok');
        this.cargar();
      },
      error: (e) => this.toast.mostrar(mensajeDeError(e), 'err'),
    });
  }

  private claveOrden(propuestaId: string): string {
    let clave = this.clavesOrden.get(propuestaId);
    if (!clave) {
      clave = nuevaClaveIdempotencia();
      this.clavesOrden.set(propuestaId, clave);
    }
    return clave;
  }

  /** Acepta la propuesta (si falta) y crea su orden; el pago se hace desde "Mis órdenes". */
  protected async aceptar(p: PropuestaPersonalizada): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: p.aceptadoEl ? '¿Crear la orden?' : '¿Aceptar la propuesta?',
      mensaje: `Se creará una orden por S/ ${p.precio.toFixed(2)} ${p.ciclo === 'Anual' ? 'al año' : 'al mes'} con estas condiciones. El plan se activa cuando confirmemos el pago.`,
      aceptar: p.aceptadoEl ? 'Sí, crear orden' : 'Sí, aceptar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    const crearOrden = () =>
      this.api.crearOrdenPropuesta(p.id, this.claveOrden(p.id)).subscribe({
        next: () => {
          this.ocupado.set(false);
          this.toast.mostrar('Orden creada. Págala desde "Mis órdenes".', 'ok');
          this.ordenCreada.emit();
          this.cargar();
        },
        error: (e) => {
          this.ocupado.set(false);
          this.toast.mostrar(mensajeDeError(e, 'No se pudo crear la orden.'), 'err');
          this.cargar();
        },
      });
    if (p.aceptadoEl) {
      crearOrden();
      return;
    }
    this.api.aceptarPropuesta(p.id).subscribe({
      next: () => crearOrden(),
      error: (e) => {
        this.ocupado.set(false);
        this.toast.mostrar(mensajeDeError(e, 'No se pudo aceptar la propuesta.'), 'err');
      },
    });
  }
}
