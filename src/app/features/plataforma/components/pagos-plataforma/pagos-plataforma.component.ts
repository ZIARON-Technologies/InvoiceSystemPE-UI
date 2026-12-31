import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EstadoIntentoPago } from '../../../../core/services/api/contratacion.api';
import {
  IncidenciaPlataforma,
  IntentoPendiente,
  PlataformaApi,
  VoucherPendiente,
  VoucherResuelto,
} from '../../../../core/services/api/plataforma.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { guardarArchivo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Texto claro de cada estado de intento. */
const ESTADOS: Record<EstadoIntentoPago, string> = {
  Preparando: 'Preparando',
  Preparado: 'Esperando pago',
  ResultadoDesconocido: 'Resultado desconocido',
  Reservado: 'Renovación reservada',
  CerradoSinPago: 'Cerrado sin pago',
  RequiereAutenticacion: 'Requiere 3DS',
};

/**
 * Pagos de plataforma: intentos sin período aplicado (conciliar con la referencia del proveedor o cerrar sin cobro) y
 * vouchers de transferencia por revisar. Ninguna acción devuelve ni cobra dinero: conciliar registra un pago que la API
 * verifica con el proveedor; cerrar solo deja de bloquear la cuenta y un cobro tardío queda en revisión.
 */
@Component({
  selector: 'app-pagos-plataforma',
  imports: [DatePipe, DecimalPipe, FormsModule, IconComponent, ModalComponent],
  template: `
    <div class="flex flex-col gap-4">
      <section class="ui-card" aria-labelledby="intentos-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="clock-3" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="intentos-titulo">
              Intentos de pago sin período aplicado
            </h2>
            <div class="ui-card-subtitle">
              Un resultado desconocido no se reintenta: se concilia con la referencia del proveedor
              o se cierra.
            </div>
          </div>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="cargarIntentos()">
            <app-icon name="rotate-ccw" [size]="15" />Actualizar
          </button>
        </div>
        @if (errorIntentos(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (intentos().length === 0) {
          <div class="ui-empty">No hay intentos pendientes.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th>Medio</th>
                  <th>Estado</th>
                  <th class="is-num">Importe</th>
                  <th>Vence</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (i of intentos(); track i.intentoId) {
                  <tr>
                    <td>{{ i.cuenta }}</td>
                    <td>{{ i.medio }}</td>
                    <td>{{ estado(i.estado) }}</td>
                    <td class="is-num">S/ {{ i.importe | number: '1.2-2' }}</td>
                    <td>{{ i.expiraEl | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="abrir(i, 'conciliar')"
                      >
                        Conciliar
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="abrir(i, 'cerrar')"
                      >
                        Cerrar sin cobro
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="vouchers-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="banknote" [size]="17" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="vouchers-titulo">
              Constancias de transferencia por revisar
            </h2>
            <div class="ui-card-subtitle">
              Aprueba solo después de verificar la operación en el banco.
            </div>
          </div>
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="cargarVouchers()">
            <app-icon name="rotate-ccw" [size]="15" />Actualizar
          </button>
        </div>
        @if (errorVouchers(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (vouchers().length === 0) {
          <div class="ui-empty">No hay constancias pendientes.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th>Plan</th>
                  <th class="is-num">Importe</th>
                  <th>Destino</th>
                  <th>Recibido</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (v of vouchers(); track v.idPublico) {
                  <tr>
                    <td>{{ v.cuentaNombre }}</td>
                    <td>{{ v.plan }} · {{ v.ciclo }}</td>
                    <td class="is-num">S/ {{ v.importe | number: '1.2-2' }}</td>
                    <td>{{ v.destino?.entidad ?? '—' }} {{ v.destino?.numeroCuenta ?? '' }}</td>
                    <td>{{ v.recibidoEl | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="descargar(v)"
                      >
                        <app-icon name="download" [size]="15" />Constancia
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="abrirVoucher(v)"
                      >
                        Resolver
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="incidencias-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon" style="--kpi-color: var(--err); --kpi-bg: var(--err-bg)"
            ><app-icon name="shield-alert" [size]="17"
          /></span>
          <div class="min-w-0 flex-1">
            <h2 class="ui-card-title" id="incidencias-titulo">Devoluciones y disputas</h2>
            <div class="ui-card-subtitle">
              El período afectado queda bloqueado. Registrar la revisión no lo desbloquea ni
              devuelve dinero.
            </div>
          </div>
        </div>
        @if (errorIncidencias(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (incidencias().length === 0) {
          <div class="ui-empty">No hay incidencias pendientes.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th class="is-num">Importe</th>
                  <th>Incidencia</th>
                  <th>Pagado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (i of incidencias(); track i.pagoId) {
                  <tr>
                    <td>{{ i.cuenta }}</td>
                    <td class="is-num">{{ i.moneda }} {{ i.importe | number: '1.2-2' }}</td>
                    <td>{{ textoIncidencia(i) }}</td>
                    <td>{{ i.verificadoEl | date: 'dd/MM/yyyy' }}</td>
                    <td>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="abrirIncidencia(i)"
                      >
                        Registrar revisión
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="ui-card" aria-labelledby="resueltos-titulo">
        <div class="ui-card-header">
          <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
          <h2 class="ui-card-title min-w-0 flex-1" id="resueltos-titulo">Constancias resueltas</h2>
          <select
            class="ui-select w-auto"
            aria-label="Filtrar constancias resueltas"
            (change)="filtrarResueltos($event)"
          >
            <option value="">Todas</option>
            <option value="true">Aprobadas</option>
            <option value="false">Rechazadas</option>
          </select>
        </div>
        @if (resueltos().length === 0) {
          <div class="ui-empty">Sin constancias resueltas.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th>Plan</th>
                  <th class="is-num">Importe</th>
                  <th>Resultado</th>
                  <th>Resuelto</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                @for (v of resueltos(); track v.idPublico) {
                  <tr>
                    <td>{{ v.cuentaNombre }}</td>
                    <td>{{ v.plan }} · {{ v.ciclo }}</td>
                    <td class="is-num">S/ {{ v.importe | number: '1.2-2' }}</td>
                    <td>
                      <span
                        class="ui-status"
                        [class.is-ok]="v.aprobado"
                        [class.is-err]="!v.aprobado"
                        >{{ v.aprobado ? 'Aprobada' : 'Rechazada' }}</span
                      >
                    </td>
                    <td>{{ v.resueltoEl ? (v.resueltoEl | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                    <td class="break-words">{{ v.motivo ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>

    <app-modal
      [(abierto)]="modalIncidencia"
      titulo="Registrar la revisión"
      subtitulo="Queda en la auditoría. El bloqueo del período se mantiene hasta definir la política de reembolsos."
    >
      <div class="ui-field">
        <label class="ui-label" for="incidencia-motivo">Qué revisaste y qué se hará</label>
        <textarea
          id="incidencia-motivo"
          class="ui-input min-h-20"
          maxlength="500"
          [(ngModel)]="motivo"
        ></textarea>
      </div>
      @if (errorModal(); as e) {
        <div class="ui-alert is-err mt-3" role="alert">{{ e }}</div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalIncidencia.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="ocupado() || !motivo.trim()"
          (click)="confirmarIncidencia()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(abierto)]="modalIntento"
      [titulo]="accion() === 'cerrar' ? 'Cerrar el intento sin cobro' : 'Conciliar el pago'"
      [subtitulo]="
        accion() === 'cerrar'
          ? 'Solo si comprobaste en el proveedor que no hubo cobro. Un cobro tardío quedará en revisión.'
          : 'Usa la referencia del proveedor; el sistema la consulta antes de registrar el pago.'
      "
    >
      <div class="flex flex-col gap-3">
        @if (accion() === 'conciliar') {
          <div class="ui-field">
            <label class="ui-label" for="conciliar-referencia">Referencia del proveedor</label>
            <input
              id="conciliar-referencia"
              class="ui-input"
              autocomplete="off"
              maxlength="100"
              [(ngModel)]="referencia"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="intento-motivo">Motivo (qué revisaste)</label>
          <textarea
            id="intento-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="motivo"
          ></textarea>
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalIntento.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="
            ocupado() || !motivo.trim() || (accion() === 'conciliar' && !referencia.trim())
          "
          (click)="confirmarIntento()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(abierto)]="modalVoucher"
      titulo="Resolver la constancia"
      subtitulo="Aprobar registra el pago y activa el plan; rechazar avisa al titular con el motivo."
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-4">
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="aprobar()"
              (change)="aprobar.set(true)"
            />Aprobar</label
          >
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="!aprobar()"
              (change)="aprobar.set(false)"
            />Rechazar</label
          >
        </div>
        @if (aprobar()) {
          <div class="ui-field">
            <label class="ui-label" for="voucher-banco">Banco donde verificaste la operación</label>
            <input id="voucher-banco" class="ui-input" maxlength="100" [(ngModel)]="banco" />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-referencia">Número de operación</label>
            <input
              id="voucher-referencia"
              class="ui-input"
              maxlength="100"
              [(ngModel)]="operacion"
            />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-importe">Importe recibido (S/)</label>
            <input
              id="voucher-importe"
              class="ui-input"
              inputmode="decimal"
              maxlength="12"
              [(ngModel)]="importe"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="voucher-motivo">Motivo o comentario</label>
          <textarea
            id="voucher-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="motivo"
          ></textarea>
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="modalVoucher.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="
            ocupado() ||
            !motivo.trim() ||
            (aprobar() && (!banco.trim() || !operacion.trim() || !importe.trim()))
          "
          (click)="confirmarVoucher()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagosPlataformaComponent {
  private readonly api = inject(PlataformaApi);
  private readonly confirmar = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly intentos = signal<IntentoPendiente[]>([]);
  protected readonly vouchers = signal<VoucherPendiente[]>([]);
  protected readonly errorIntentos = signal<string | null>(null);
  protected readonly errorVouchers = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  protected readonly modalIntento = signal(false);
  protected readonly accion = signal<'conciliar' | 'cerrar'>('conciliar');
  private intento: IntentoPendiente | null = null;
  protected referencia = '';
  protected motivo = '';

  protected readonly modalVoucher = signal(false);
  protected readonly aprobar = signal(true);
  private voucher: VoucherPendiente | null = null;
  protected banco = '';
  protected operacion = '';
  protected importe = '';

  protected readonly incidencias = signal<IncidenciaPlataforma[]>([]);
  protected readonly errorIncidencias = signal<string | null>(null);
  protected readonly resueltos = signal<VoucherResuelto[]>([]);
  protected readonly modalIncidencia = signal(false);
  private incidencia: IncidenciaPlataforma | null = null;

  constructor() {
    this.cargarIntentos();
    this.cargarVouchers();
    this.cargarIncidencias();
    this.cargarResueltos(null);
  }

  private cargarIncidencias(): void {
    this.errorIncidencias.set(null);
    this.api.incidencias().subscribe({
      next: (p) => this.incidencias.set(p.items),
      error: (e) =>
        this.errorIncidencias.set(mensajeDeError(e, 'No pudimos cargar las incidencias.')),
    });
  }

  private cargarResueltos(aprobado: boolean | null): void {
    this.api.vouchersResueltos(aprobado).subscribe({
      next: (p) => this.resueltos.set(p.items),
      error: () => this.resueltos.set([]),
    });
  }

  protected filtrarResueltos(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.cargarResueltos(valor === '' ? null : valor === 'true');
  }

  protected textoIncidencia(i: IncidenciaPlataforma): string {
    const partes: string[] = [];
    if (i.disputa) partes.push('Disputa');
    if (i.reversion) partes.push('Reversión');
    if (i.centimosDevueltos > 0)
      partes.push(`Devolución de ${(i.centimosDevueltos / 100).toFixed(2)}`);
    return partes.join(' · ') || 'Por revisar';
  }

  protected abrirIncidencia(i: IncidenciaPlataforma): void {
    this.incidencia = i;
    this.motivo = '';
    this.errorModal.set(null);
    this.modalIncidencia.set(true);
  }

  protected async confirmarIncidencia(): Promise<void> {
    const i = this.incidencia;
    if (!i) return;
    const ok = await this.confirmar.preguntar({
      titulo: '¿Registrar la revisión?',
      mensaje: `Se registrará tu revisión del pago de ${i.cuenta}. El período sigue bloqueado y no se mueve dinero.`,
      aceptar: 'Sí, registrar',
    });
    if (!ok) return;
    this.ocupado.set(true);
    this.api.revisarIncidencia(i.pagoId, this.motivo.trim()).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.modalIncidencia.set(false);
        this.toast.mostrar('Revisión registrada.', 'ok');
        this.cargarIncidencias();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.errorModal.set(mensajeDeError(e, 'No se pudo registrar la revisión.'));
      },
    });
  }

  cargarIntentos(): void {
    this.errorIntentos.set(null);
    this.api.intentosPendientes().subscribe({
      next: (p) => this.intentos.set(p.items),
      error: (e) => this.errorIntentos.set(mensajeDeError(e, 'No pudimos cargar los intentos.')),
    });
  }

  cargarVouchers(): void {
    this.errorVouchers.set(null);
    this.api.vouchersPendientes().subscribe({
      next: (p) => this.vouchers.set(p.items),
      error: (e) => this.errorVouchers.set(mensajeDeError(e, 'No pudimos cargar las constancias.')),
    });
  }

  protected estado(estado: EstadoIntentoPago): string {
    return ESTADOS[estado] ?? estado;
  }

  protected abrir(intento: IntentoPendiente, accion: 'conciliar' | 'cerrar'): void {
    this.intento = intento;
    this.accion.set(accion);
    this.referencia = '';
    this.motivo = '';
    this.errorModal.set(null);
    this.modalIntento.set(true);
  }

  protected async confirmarIntento(): Promise<void> {
    const intento = this.intento;
    if (!intento) {
      return;
    }
    const cerrar = this.accion() === 'cerrar';
    const ok = await this.confirmar.preguntar({
      titulo: cerrar ? '¿Cerrar el intento sin cobro?' : '¿Conciliar el pago?',
      mensaje: cerrar
        ? `Intento de ${intento.cuenta} por S/ ${intento.importe.toFixed(2)}. Confirmas que revisaste el proveedor y no hubo cobro. No se devuelve ni se cobra nada.`
        : `Se consultará la referencia con el proveedor y, si coincide, se registrará el pago de ${intento.cuenta}.`,
      aceptar: cerrar ? 'Sí, cerrar' : 'Sí, conciliar',
      peligro: cerrar,
    });
    if (!ok) {
      return;
    }
    this.ocupado.set(true);
    this.errorModal.set(null);
    const accion = cerrar
      ? this.api.cerrarIntento(intento.ordenId, this.motivo.trim())
      : this.api.conciliar(intento.ordenId, this.referencia.trim(), this.motivo.trim());
    accion.subscribe({
      next: () => {
        this.ocupado.set(false);
        this.modalIntento.set(false);
        this.toast.mostrar(cerrar ? 'Intento cerrado.' : 'Pago conciliado.', 'ok');
        this.cargarIntentos();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.errorModal.set(mensajeDeError(e, 'No se pudo completar la operación.'));
      },
    });
  }

  protected descargar(v: VoucherPendiente): void {
    this.api.archivoVoucher(v.idPublico).subscribe({
      next: (respuesta) => guardarArchivo(respuesta, 'constancia'),
      error: (e) =>
        this.toast.mostrar(mensajeDeError(e, 'No pudimos descargar la constancia.'), 'err'),
    });
  }

  protected abrirVoucher(v: VoucherPendiente): void {
    this.voucher = v;
    this.aprobar.set(true);
    this.banco = v.destino?.entidad ?? '';
    this.operacion = '';
    this.importe = v.importe.toFixed(2);
    this.motivo = '';
    this.errorModal.set(null);
    this.modalVoucher.set(true);
  }

  protected async confirmarVoucher(): Promise<void> {
    const v = this.voucher;
    if (!v) {
      return;
    }
    const aprobar = this.aprobar();
    const importe = aprobar ? Number(this.importe.replace(',', '.')) : null;
    if (aprobar && (importe === null || !Number.isFinite(importe) || importe <= 0)) {
      this.errorModal.set('Escribe el importe recibido.');
      return;
    }
    const ok = await this.confirmar.preguntar({
      titulo: aprobar ? '¿Aprobar la constancia?' : '¿Rechazar la constancia?',
      mensaje: aprobar
        ? `Confirmas que verificaste en el banco S/ ${importe!.toFixed(2)} de ${v.cuentaNombre}. Se registrará el pago y se activará el plan.`
        : `Se avisará a ${v.cuentaNombre} con el motivo indicado.`,
      aceptar: aprobar ? 'Sí, aprobar' : 'Sí, rechazar',
      peligro: !aprobar,
    });
    if (!ok) {
      return;
    }
    this.ocupado.set(true);
    this.errorModal.set(null);
    this.api
      .resolverVoucher(v.idPublico, {
        aprobar,
        motivo: this.motivo.trim(),
        entidadBancaria: aprobar ? this.banco.trim() : null,
        referenciaBancaria: aprobar ? this.operacion.trim() : null,
        importeConfirmado: importe,
      })
      .subscribe({
        next: () => {
          this.ocupado.set(false);
          this.modalVoucher.set(false);
          this.toast.mostrar(aprobar ? 'Constancia aprobada.' : 'Constancia rechazada.', 'ok');
          this.cargarVouchers();
          this.cargarResueltos(null);
        },
        error: (e) => {
          this.ocupado.set(false);
          this.errorModal.set(mensajeDeError(e, 'No se pudo resolver la constancia.'));
        },
      });
  }
}
