import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import {
  CondicionesOrden,
  ContratacionApi,
  CuentaDestino,
  DisponibilidadPagos,
  InformacionTransferencia,
  OrdenResumen,
  condicionesDe,
} from '../../../../core/services/api/contratacion.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Estado visible de una orden: texto claro y color. */
interface EstadoVisible {
  texto: string;
  tono: 'ok' | 'info' | 'warn' | 'err';
}

/** Formatos que acepta la API para el voucher. */
const TIPOS_VOUCHER = ['image/png', 'image/jpeg'];

/**
 * Órdenes del titular con su estado real (pago, voucher, período e incidencias) y las acciones que permite la API:
 * pagar por transferencia, aplicar sin cobro (importe cero), aceptar un cambio o liberar un cupón. Solo se muestra un
 * plan como activado cuando la API informa el período aplicado. Tarjeta e Izipay se muestran como no disponibles hasta
 * validarlos con el proveedor.
 */
@Component({
  selector: 'app-ordenes',
  imports: [DatePipe, DecimalPipe, IconComponent, ModalComponent],
  template: `
    <section class="ui-card" aria-labelledby="ordenes-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="receipt-text" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="ordenes-titulo">Tus órdenes</h2>
          <div class="ui-card-subtitle">
            El plan se activa cuando confirmamos el pago, no al enviar el voucher.
          </div>
        </div>
        <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="cargar()">
          <app-icon name="rotate-ccw" [size]="15" />Actualizar
        </button>
      </div>

      @if (medios(); as m) {
        <div class="flex flex-wrap gap-2 border-b border-line px-[1.15rem] py-3 text-sm">
          <span class="ui-status" [class.is-ok]="m.transferenciaConfigurada"
            >Transferencia: {{ m.transferenciaConfigurada ? 'disponible' : 'no disponible' }}</span
          >
          <span class="ui-status">Tarjeta: próximamente</span>
          <span class="ui-status">Izipay: próximamente</span>
        </div>
      }

      @if (error(); as mensaje) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
          </div>
        </div>
      } @else if (ordenes() === null) {
        <div class="ui-empty">Cargando tus órdenes…</div>
      } @else if (ordenes()!.length === 0) {
        <div class="ui-empty">Todavía no tienes órdenes. Elige un plan para crear una.</div>
      } @else {
        <ul class="m-0 flex list-none flex-col p-0">
          @for (r of ordenes()!; track r.orden.idPublico) {
            <li
              class="flex flex-wrap items-start gap-3 border-b border-line px-[1.15rem] py-3 last:border-b-0"
            >
              <div class="min-w-0 flex-1">
                <strong class="block">
                  {{ r.orden.nombrePlan }} · {{ r.orden.ciclo === 'Anual' ? 'anual' : 'mensual' }}
                  @if (r.orden.cambioAlFinalizar !== null) {
                    · cambio {{ r.orden.cambioAlFinalizar ? 'al finalizar' : 'inmediato' }}
                  }
                </strong>
                <span class="text-sm text-muted">
                  S/ {{ r.orden.importe | number: '1.2-2' }}
                  @if (r.cupon; as c) {
                    · cupón {{ c.codigo }} (−S/ {{ c.descuento | number: '1.2-2' }})
                  }
                  · creada el {{ r.orden.creadoEl | date: 'dd/MM/yyyy HH:mm' }}
                  @if (r.inicio && r.fin) {
                    · vigencia {{ r.inicio | date: 'dd/MM/yyyy' }} –
                    {{ r.fin | date: 'dd/MM/yyyy' }}
                  }
                </span>
                @if (r.voucher?.aprobado === false && r.voucher?.motivoResolucion) {
                  <span class="block text-sm text-err"
                    >Motivo: {{ r.voucher!.motivoResolucion }}</span
                  >
                }
              </div>
              <span class="ui-status" [class]="'is-' + estado(r).tono">{{ estado(r).texto }}</span>
              <div class="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
                @if (puedeAplicarSinCobro(r)) {
                  <button
                    class="ui-btn ui-btn-primary ui-btn-sm"
                    type="button"
                    [disabled]="ocupado()"
                    (click)="aplicarSinCobro(r)"
                  >
                    Aplicar sin cobro
                  </button>
                } @else if (puedePagar(r) && medios()?.transferenciaConfigurada) {
                  <button
                    class="ui-btn ui-btn-primary ui-btn-sm"
                    type="button"
                    [disabled]="ocupado()"
                    (click)="abrirTransferencia(r)"
                  >
                    <app-icon name="banknote" [size]="15" />Pagar por transferencia
                  </button>
                }
                @if (r.estadoCupon === 'Reservada' && !r.pagoVerificado && !r.voucher) {
                  <button
                    class="ui-btn ui-btn-ghost ui-btn-sm"
                    type="button"
                    [disabled]="ocupado()"
                    (click)="liberarCupon(r)"
                  >
                    Liberar cupón
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>

    <app-modal
      [(abierto)]="transferenciaAbierta"
      titulo="Pagar por transferencia"
      subtitulo="Transfiere el importe exacto y envía la constancia. Un operador la revisa antes de activar el plan."
    >
      @if (seleccion(); as r) {
        <div class="flex flex-col gap-4">
          <p class="m-0 text-sm">
            Importe a transferir:
            <strong class="font-display text-lg">S/ {{ r.orden.importe | number: '1.2-2' }}</strong>
          </p>
          @if (transferencia(); as t) {
            <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
              <legend class="ui-label mb-1">Cuenta de destino</legend>
              @for (c of t.cuentas; track c.idPublico) {
                <label class="ui-check items-start rounded-lg border border-line p-3">
                  <input
                    type="radio"
                    name="destino"
                    [checked]="destino() === c.idPublico"
                    (change)="destino.set(c.idPublico)"
                  />
                  <span class="min-w-0 break-words text-text">
                    <strong>{{ c.entidad }}</strong> · {{ c.moneda }}<br />
                    Cuenta {{ c.numeroCuenta }}
                    @if (c.cci) {
                      <br />CCI {{ c.cci }}
                    }
                    <br /><span class="text-muted">Titular: {{ c.titular }}</span>
                  </span>
                </label>
              }
            </fieldset>
            <div class="ui-field">
              <label class="ui-label" for="voucher-archivo"
                >Constancia (PNG o JPG, hasta {{ maxKb(t) }} KB)</label
              >
              <input
                id="voucher-archivo"
                class="ui-input"
                type="file"
                accept="image/png,image/jpeg"
                (change)="elegirArchivo($event, t)"
              />
            </div>
            <label class="ui-check">
              <input
                type="checkbox"
                [checked]="acepta()"
                (change)="acepta.set($any($event.target).checked)"
              />
              Acepto las condiciones de la orden y confirmo que transferí el importe indicado.
            </label>
          } @else {
            <div class="ui-empty">Cargando cuentas…</div>
          }
          @if (errorTransferencia(); as mensaje) {
            <div class="ui-alert is-err" role="alert">
              <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
            </div>
          }
        </div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="transferenciaAbierta.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="ocupado() || !destino() || !archivo() || !acepta()"
          (click)="enviarVoucher()"
        >
          <app-icon name="send" [size]="16" />Enviar constancia
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdenesComponent {
  private readonly api = inject(ContratacionApi);
  private readonly confirmar = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly ordenes = signal<OrdenResumen[] | null>(null);
  protected readonly medios = signal<DisponibilidadPagos | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  protected readonly transferenciaAbierta = signal(false);
  protected readonly seleccion = signal<OrdenResumen | null>(null);
  protected readonly transferencia = signal<InformacionTransferencia | null>(null);
  protected readonly destino = signal<string | null>(null);
  protected readonly archivo = signal<File | null>(null);
  protected readonly acepta = signal(false);
  protected readonly errorTransferencia = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.error.set(null);
    this.api
      .mediosPago()
      .subscribe({ next: (m) => this.medios.set(m), error: () => this.medios.set(null) });
    this.api.listarOrdenes(1, 20).subscribe({
      next: (pagina) => this.ordenes.set(pagina.items),
      error: (error) => this.error.set(mensajeDeError(error, 'No pudimos cargar tus órdenes.')),
    });
  }

  /** Estado claro a partir de lo que informa la API (nunca de una respuesta del navegador). */
  protected estado(r: OrdenResumen): EstadoVisible {
    if (r.incidenciaPago) {
      return { texto: 'Pago en revisión', tono: 'warn' };
    }
    if (r.pagoVerificado && r.inicio) {
      return { texto: 'Plan aplicado', tono: 'ok' };
    }
    if (r.pagoVerificado) {
      return { texto: 'Pago confirmado, aplicando el plan', tono: 'info' };
    }
    if (r.estadoCupon === 'Aplicada' && r.orden.importe === 0) {
      return { texto: 'Plan aplicado', tono: 'ok' };
    }
    if (r.voucher?.pendienteRevision) {
      return { texto: 'Constancia en revisión', tono: 'info' };
    }
    if (r.voucher?.aprobado === false) {
      return { texto: 'Constancia rechazada', tono: 'err' };
    }
    switch (r.estadoCheckout) {
      case 'ResultadoDesconocido':
        return { texto: 'Pago por confirmar', tono: 'warn' };
      case 'RequiereAutenticacion':
        return { texto: 'Falta autenticar la tarjeta', tono: 'warn' };
      case 'CerradoSinPago':
        return { texto: 'Cerrada sin pago', tono: 'err' };
      case 'Preparando':
      case 'Preparado':
      case 'Reservado':
        return { texto: 'Pago en proceso', tono: 'info' };
      default:
        return r.estadoCupon === 'Liberada'
          ? { texto: 'Cupón liberado', tono: 'err' }
          : { texto: 'Pendiente de pago', tono: 'warn' };
    }
  }

  /** Solo órdenes sin intento, sin voucher y sin pago; una con cualquier intento se consulta, nunca se repite. */
  protected puedePagar(r: OrdenResumen): boolean {
    return (
      r.orden.importe > 0 &&
      !r.pagoVerificado &&
      r.estadoCheckout === null &&
      !r.voucher &&
      r.estadoCupon !== 'Liberada'
    );
  }

  /** Orden de importe cero (cupón del 100% o cambio cubierto por el crédito). */
  protected puedeAplicarSinCobro(r: OrdenResumen): boolean {
    return (
      r.orden.importe === 0 &&
      !r.pagoVerificado &&
      r.estadoCheckout === null &&
      ((r.cupon !== null && r.estadoCupon === 'Reservada') || r.orden.cambioAlFinalizar !== null)
    );
  }

  protected async aplicarSinCobro(r: OrdenResumen): Promise<void> {
    const ok = await this.confirmar.preguntar({
      titulo: '¿Aplicar el plan sin cobro?',
      mensaje: `${r.orden.nombrePlan}: la orden tiene importe S/ 0.00 según el cálculo del sistema.`,
      aceptar: 'Sí, aplicar',
    });
    if (!ok) {
      return;
    }
    this.ocupado.set(true);
    const accion =
      r.orden.cambioAlFinalizar !== null
        ? this.api.aceptarCambio(r.orden)
        : this.api.aplicarCuponSinCobro(r.orden.idPublico, condicionesDe(r.orden, r.cupon));
    accion.subscribe({
      next: () => {
        if (r.orden.cambioAlFinalizar !== null) {
          this.api.aplicarCambioSinCobro(r.orden.idPublico).subscribe(this.fin('Cambio aplicado.'));
        } else {
          this.fin('Plan aplicado.').next();
        }
      },
      error: (error: unknown) => this.fin('').error(error),
    });
  }

  protected async liberarCupon(r: OrdenResumen): Promise<void> {
    const ok = await this.confirmar.preguntar({
      titulo: '¿Liberar el cupón?',
      mensaje: `La orden de ${r.orden.nombrePlan} queda sin el cupón ${r.cupon?.codigo ?? ''}. Podrás crear otra orden.`,
      aceptar: 'Sí, liberar',
      peligro: true,
    });
    if (ok) {
      this.ocupado.set(true);
      this.api.liberarCupon(r.orden.idPublico).subscribe(this.fin('Cupón liberado.'));
    }
  }

  protected abrirTransferencia(r: OrdenResumen): void {
    this.seleccion.set(r);
    this.destino.set(null);
    this.archivo.set(null);
    this.acepta.set(false);
    this.errorTransferencia.set(null);
    this.transferencia.set(null);
    this.transferenciaAbierta.set(true);
    this.api.transferencia().subscribe({
      next: (t) => {
        this.transferencia.set(t);
        this.destino.set(t.cuentas.length === 1 ? t.cuentas[0].idPublico : null);
      },
      error: (error) =>
        this.errorTransferencia.set(
          mensajeDeError(error, 'No pudimos cargar las cuentas de destino.'),
        ),
    });
  }

  protected maxKb(t: InformacionTransferencia): number {
    return Math.floor(t.maxBytesVoucher / 1024);
  }

  protected elegirArchivo(evento: Event, t: InformacionTransferencia): void {
    const archivo = (evento.target as HTMLInputElement).files?.[0] ?? null;
    this.errorTransferencia.set(null);
    if (archivo && (!TIPOS_VOUCHER.includes(archivo.type) || archivo.size > t.maxBytesVoucher)) {
      this.errorTransferencia.set(`Elige una imagen PNG o JPG de hasta ${this.maxKb(t)} KB.`);
      this.archivo.set(null);
      return;
    }
    this.archivo.set(archivo);
  }

  protected async enviarVoucher(): Promise<void> {
    const r = this.seleccion();
    const archivo = this.archivo();
    const destino = this.destino();
    const cuenta: CuentaDestino | undefined = this.transferencia()?.cuentas.find(
      (c) => c.idPublico === destino,
    );
    if (!r || !archivo || !destino || !cuenta) {
      return;
    }
    const ok = await this.confirmar.preguntar({
      titulo: '¿Enviar la constancia?',
      mensaje: `Transferencia de S/ ${r.orden.importe.toFixed(2)} a ${cuenta.entidad}. El plan se activará cuando un operador la confirme.`,
      aceptar: 'Sí, enviar',
    });
    if (!ok) {
      return;
    }
    this.ocupado.set(true);
    this.errorTransferencia.set(null);
    const condiciones: CondicionesOrden = condicionesDe(r.orden, r.cupon);
    const enviar = () =>
      this.api.enviarVoucher(r.orden.idPublico, archivo, destino, condiciones).subscribe({
        next: () => {
          this.transferenciaAbierta.set(false);
          this.fin('Constancia enviada. Te avisaremos cuando se revise.').next();
        },
        error: (error: unknown) => {
          this.ocupado.set(false);
          this.errorTransferencia.set(mensajeDeError(error, 'No pudimos enviar la constancia.'));
        },
      });
    // Un cambio de plan se acepta antes de pagarlo, con las condiciones calculadas por la API.
    if (r.orden.cambioAlFinalizar !== null) {
      this.api.aceptarCambio(r.orden).subscribe({
        next: enviar,
        error: (error: unknown) => {
          this.ocupado.set(false);
          this.errorTransferencia.set(
            mensajeDeError(error, 'El cambio de plan ya no está vigente.'),
          );
        },
      });
    } else {
      enviar();
    }
  }

  private fin(mensaje: string): { next: () => void; error: (error: unknown) => void } {
    return {
      next: () => {
        this.ocupado.set(false);
        if (mensaje) {
          this.toast.mostrar(mensaje, 'ok');
        }
        this.cargar();
      },
      error: (error: unknown) => {
        this.ocupado.set(false);
        this.toast.mostrar(mensajeDeError(error, 'No pudimos completar la operación.'), 'err');
        this.cargar();
      },
    };
  }
}
