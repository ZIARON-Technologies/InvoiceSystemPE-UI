import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PaymentAttemptStatus } from '../../../../core/services/api/checkout.api';
import {
  PlatformIncident,
  PendingAttempt,
  PlatformApi,
  PendingVoucher,
  ResolvedVoucher,
} from '../../../../core/services/api/platform.api';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { saveFile } from '../../../../core/utils/files';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

/** Texto claro de cada estado de intento. */
const STATUSES: Record<PaymentAttemptStatus, string> = {
  Preparing: 'Preparing',
  Prepared: 'Esperando pago',
  UnknownResult: 'Resultado desconocido',
  Reserved: 'Renovación reservada',
  ClosedWithoutPayment: 'Cerrado sin pago',
  RequiresAuthentication: 'Requiere 3DS',
};

/**
 * Pagos de plataforma: intentos sin período aplicado (conciliar con la referencia del proveedor o cerrar sin cobro) y
 * vouchers de transferencia por revisar. Ninguna acción devuelve ni cobra dinero: conciliar registra un pago que la API
 * verifica con el proveedor; cerrar solo deja de bloquear la cuenta y un cobro tardío queda en revisión.
 */
@Component({
  selector: 'app-platform-payments',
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
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="loadAttempts()">
            <app-icon name="rotate-ccw" [size]="15" />Actualizar
          </button>
        </div>
        @if (attemptsError(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (attempts().length === 0) {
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
                @for (i of attempts(); track i.attemptId) {
                  <tr>
                    <td>{{ i.account }}</td>
                    <td>{{ i.method }}</td>
                    <td>{{ status(i.status) }}</td>
                    <td class="is-num">S/ {{ i.amount | number: '1.2-2' }}</td>
                    <td>{{ i.expiresAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="open(i, 'reconcile')"
                      >
                        Conciliar
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="open(i, 'close')"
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
          <button class="ui-btn ui-btn-ghost ui-btn-sm" type="button" (click)="loadVouchers()">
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
                @for (v of vouchers(); track v.publicId) {
                  <tr>
                    <td>{{ v.nameAccount }}</td>
                    <td>{{ v.plan }} · {{ v.cycle }}</td>
                    <td class="is-num">S/ {{ v.amount | number: '1.2-2' }}</td>
                    <td>{{ v.destination?.entity ?? '—' }} {{ v.destination?.accountNumber ?? '' }}</td>
                    <td>{{ v.receivedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="whitespace-nowrap">
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="download(v)"
                      >
                        <app-icon name="download" [size]="15" />Constancia
                      </button>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="openVoucher(v)"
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
        @if (incidentsError(); as e) {
          <div class="p-[1.15rem]">
            <div class="ui-alert is-err" role="alert">{{ e }}</div>
          </div>
        } @else if (incidents().length === 0) {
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
                @for (i of incidents(); track i.paymentId) {
                  <tr>
                    <td>{{ i.account }}</td>
                    <td class="is-num">{{ i.currency }} {{ i.amount | number: '1.2-2' }}</td>
                    <td>{{ incidentText(i) }}</td>
                    <td>{{ i.verifiedAt | date: 'dd/MM/yyyy' }}</td>
                    <td>
                      <button
                        class="ui-btn ui-btn-ghost ui-btn-sm"
                        type="button"
                        (click)="openIncident(i)"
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
            (change)="filterResolved($event)"
          >
            <option value="">Todas</option>
            <option value="true">Aprobadas</option>
            <option value="false">Rechazadas</option>
          </select>
        </div>
        @if (resolvedItems().length === 0) {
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
                @for (v of resolvedItems(); track v.publicId) {
                  <tr>
                    <td>{{ v.nameAccount }}</td>
                    <td>{{ v.plan }} · {{ v.cycle }}</td>
                    <td class="is-num">S/ {{ v.amount | number: '1.2-2' }}</td>
                    <td>
                      <span
                        class="ui-status"
                        [class.is-ok]="v.approved"
                        [class.is-err]="!v.approved"
                        >{{ v.approved ? 'Aprobada' : 'Rejected' }}</span
                      >
                    </td>
                    <td>{{ v.resolvedAt ? (v.resolvedAt | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                    <td class="break-words">{{ v.reason ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>

    <app-modal
      [(isOpen)]="incidentModal"
      title="Registrar la revisión"
      subtitle="Queda en la auditoría. El bloqueo del período se mantiene hasta definir la política de reembolsos."
    >
      <div class="ui-field">
        <label class="ui-label" for="incidencia-motivo">Qué revisaste y qué se hará</label>
        <textarea
          id="incidencia-motivo"
          class="ui-input min-h-20"
          maxlength="500"
          [(ngModel)]="reason"
        ></textarea>
      </div>
      @if (errorModal(); as e) {
        <div class="ui-alert is-err mt-3" role="alert">{{ e }}</div>
      }
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="incidentModal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="busy() || !reason.trim()"
          (click)="confirmIncident()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="attemptModal"
      [title]="action() === 'close' ? 'Cerrar el intento sin cobro' : 'Conciliar el pago'"
      [subtitle]="
        action() === 'close'
          ? 'Solo si comprobaste en el proveedor que no hubo cobro. Un cobro tardío quedará en revisión.'
          : 'Usa la referencia del proveedor; el sistema la consulta antes de registrar el pago.'
      "
    >
      <div class="flex flex-col gap-3">
        @if (action() === 'reconcile') {
          <div class="ui-field">
            <label class="ui-label" for="conciliar-referencia">Referencia del proveedor</label>
            <input
              id="conciliar-referencia"
              class="ui-input"
              autocomplete="off"
              maxlength="100"
              [(ngModel)]="reference"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="intento-motivo">Motivo (qué revisaste)</label>
          <textarea
            id="intento-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
          ></textarea>
        </div>
        @if (errorModal(); as e) {
          <div class="ui-alert is-err" role="alert">{{ e }}</div>
        }
      </div>
      <ng-container pie>
        <button class="ui-btn ui-btn-ghost" type="button" (click)="attemptModal.set(false)">
          Cancelar
        </button>
        <button
          class="ui-btn ui-btn-primary"
          type="button"
          [disabled]="
            busy() || !reason.trim() || (action() === 'reconcile' && !reference.trim())
          "
          (click)="confirmAttempt()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [(isOpen)]="modalVoucher"
      title="Resolver la constancia"
      subtitle="Aprobar registra el pago y activa el plan; rechazar avisa al titular con el motivo."
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-4">
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="approve()"
              (change)="approve.set(true)"
            />Aprobar</label
          >
          <label class="ui-check"
            ><input
              type="radio"
              name="resolucion"
              [checked]="!approve()"
              (change)="approve.set(false)"
            />Rechazar</label
          >
        </div>
        @if (approve()) {
          <div class="ui-field">
            <label class="ui-label" for="voucher-banco">Banco donde verificaste la operación</label>
            <input id="voucher-banco" class="ui-input" maxlength="100" [(ngModel)]="bank" />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-referencia">Número de operación</label>
            <input
              id="voucher-referencia"
              class="ui-input"
              maxlength="100"
              [(ngModel)]="operation"
            />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="voucher-importe">Importe recibido (S/)</label>
            <input
              id="voucher-importe"
              class="ui-input"
              inputmode="decimal"
              maxlength="12"
              [(ngModel)]="amount"
            />
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="voucher-motivo">Motivo o comentario</label>
          <textarea
            id="voucher-motivo"
            class="ui-input min-h-20"
            maxlength="500"
            [(ngModel)]="reason"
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
            busy() ||
            !reason.trim() ||
            (approve() && (!bank.trim() || !operation.trim() || !amount.trim()))
          "
          (click)="confirmVoucher()"
        >
          Continuar
        </button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformPaymentsComponent {
  private readonly api = inject(PlatformApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly attempts = signal<PendingAttempt[]>([]);
  protected readonly vouchers = signal<PendingVoucher[]>([]);
  protected readonly attemptsError = signal<string | null>(null);
  protected readonly errorVouchers = signal<string | null>(null);
  protected readonly errorModal = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly attemptModal = signal(false);
  protected readonly action = signal<'reconcile' | 'close'>('reconcile');
  private attempt: PendingAttempt | null = null;
  protected reference = '';
  protected reason = '';

  protected readonly modalVoucher = signal(false);
  protected readonly approve = signal(true);
  private voucher: PendingVoucher | null = null;
  protected bank = '';
  protected operation = '';
  protected amount = '';

  protected readonly incidents = signal<PlatformIncident[]>([]);
  protected readonly incidentsError = signal<string | null>(null);
  protected readonly resolvedItems = signal<ResolvedVoucher[]>([]);
  protected readonly incidentModal = signal(false);
  private incident: PlatformIncident | null = null;

  constructor() {
    this.loadAttempts();
    this.loadVouchers();
    this.loadIncidents();
    this.loadResolved(null);
  }

  private loadIncidents(): void {
    this.incidentsError.set(null);
    this.api.incidents().subscribe({
      next: (p) => this.incidents.set(p.items),
      error: (e) =>
        this.incidentsError.set(errorMessage(e, 'No pudimos cargar las incidencias.')),
    });
  }

  private loadResolved(approved: boolean | null): void {
    this.api.resolvedVouchers(approved).subscribe({
      next: (p) => this.resolvedItems.set(p.items),
      error: () => this.resolvedItems.set([]),
    });
  }

  protected filterResolved(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.loadResolved(value === '' ? null : value === 'true');
  }

  protected incidentText(i: PlatformIncident): string {
    const parts: string[] = [];
    if (i.dispute) parts.push('Disputa');
    if (i.reversion) parts.push('Reversión');
    if (i.returnedCents > 0)
      parts.push(`Devolución de ${(i.returnedCents / 100).toFixed(2)}`);
    return parts.join(' · ') || 'Por revisar';
  }

  protected openIncident(i: PlatformIncident): void {
    this.incident = i;
    this.reason = '';
    this.errorModal.set(null);
    this.incidentModal.set(true);
  }

  protected async confirmIncident(): Promise<void> {
    const i = this.incident;
    if (!i) return;
    const ok = await this.confirm.ask({
      title: '¿Registrar la revisión?',
      message: `Se registrará tu revisión del pago de ${i.account}. El período sigue bloqueado y no se mueve dinero.`,
      accept: 'Sí, registrar',
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.reviewIncident(i.paymentId, this.reason.trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.incidentModal.set(false);
        this.toast.show('Revisión registrada.', 'ok');
        this.loadIncidents();
      },
      error: (e) => {
        this.busy.set(false);
        this.errorModal.set(errorMessage(e, 'No se pudo registrar la revisión.'));
      },
    });
  }

  loadAttempts(): void {
    this.attemptsError.set(null);
    this.api.pendingAttempts().subscribe({
      next: (p) => this.attempts.set(p.items),
      error: (e) => this.attemptsError.set(errorMessage(e, 'No pudimos cargar los intentos.')),
    });
  }

  loadVouchers(): void {
    this.errorVouchers.set(null);
    this.api.pendingVouchers().subscribe({
      next: (p) => this.vouchers.set(p.items),
      error: (e) => this.errorVouchers.set(errorMessage(e, 'No pudimos cargar las constancias.')),
    });
  }

  protected status(status: PaymentAttemptStatus): string {
    return STATUSES[status] ?? status;
  }

  protected open(attempt: PendingAttempt, action: 'reconcile' | 'close'): void {
    this.attempt = attempt;
    this.action.set(action);
    this.reference = '';
    this.reason = '';
    this.errorModal.set(null);
    this.attemptModal.set(true);
  }

  protected async confirmAttempt(): Promise<void> {
    const attempt = this.attempt;
    if (!attempt) {
      return;
    }
    const close = this.action() === 'close';
    const ok = await this.confirm.ask({
      title: close ? '¿Cerrar el intento sin cobro?' : '¿Conciliar el pago?',
      message: close
        ? `Intento de ${attempt.account} por S/ ${attempt.amount.toFixed(2)}. Confirmas que revisaste el proveedor y no hubo cobro. No se devuelve ni se cobra nada.`
        : `Se consultará la referencia con el proveedor y, si coincide, se registrará el pago de ${attempt.account}.`,
      accept: close ? 'Sí, cerrar' : 'Sí, conciliar',
      danger: close,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.errorModal.set(null);
    const action = close
      ? this.api.closeAttempt(attempt.orderId, this.reason.trim())
      : this.api.reconcile(attempt.orderId, this.reference.trim(), this.reason.trim());
    action.subscribe({
      next: () => {
        this.busy.set(false);
        this.attemptModal.set(false);
        this.toast.show(close ? 'Intento cerrado.' : 'Pago conciliado.', 'ok');
        this.loadAttempts();
      },
      error: (e) => {
        this.busy.set(false);
        this.errorModal.set(errorMessage(e, 'No se pudo completar la operación.'));
      },
    });
  }

  protected download(v: PendingVoucher): void {
    this.api.voucherFile(v.publicId).subscribe({
      next: (response) => saveFile(response, 'constancia'),
      error: (e) =>
        this.toast.show(errorMessage(e, 'No pudimos descargar la constancia.'), 'err'),
    });
  }

  protected openVoucher(v: PendingVoucher): void {
    this.voucher = v;
    this.approve.set(true);
    this.bank = v.destination?.entity ?? '';
    this.operation = '';
    this.amount = v.amount.toFixed(2);
    this.reason = '';
    this.errorModal.set(null);
    this.modalVoucher.set(true);
  }

  protected async confirmVoucher(): Promise<void> {
    const v = this.voucher;
    if (!v) {
      return;
    }
    const approve = this.approve();
    const amount = approve ? Number(this.amount.replace(',', '.')) : null;
    if (approve && (amount === null || !Number.isFinite(amount) || amount <= 0)) {
      this.errorModal.set('Escribe el importe recibido.');
      return;
    }
    const ok = await this.confirm.ask({
      title: approve ? '¿Aprobar la constancia?' : '¿Rechazar la constancia?',
      message: approve
        ? `Confirmas que verificaste en el banco S/ ${amount!.toFixed(2)} de ${v.nameAccount}. Se registrará el pago y se activará el plan.`
        : `Se avisará a ${v.nameAccount} con el motivo indicado.`,
      accept: approve ? 'Sí, aprobar' : 'Sí, rechazar',
      danger: !approve,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.errorModal.set(null);
    this.api
      .resolveVoucher(v.publicId, {
        approve,
        reason: this.reason.trim(),
        bankEntity: approve ? this.bank.trim() : null,
        bankReference: approve ? this.operation.trim() : null,
        confirmedAmount: amount,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modalVoucher.set(false);
          this.toast.show(approve ? 'Constancia aprobada.' : 'Constancia rechazada.', 'ok');
          this.loadVouchers();
          this.loadResolved(null);
        },
        error: (e) => {
          this.busy.set(false);
          this.errorModal.set(errorMessage(e, 'No se pudo resolver la constancia.'));
        },
      });
  }
}
