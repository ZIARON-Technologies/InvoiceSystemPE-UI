import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { TEXTO_ACCION } from '../../../../core/models/auditoria.model';
import {
  EventoTecnico,
  PaginaConsulta,
  PlataformaApi,
  RegistroAuditoriaPlataforma,
} from '../../../../core/services/api/plataforma.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Registros por página. */
const TAMANO = 50;

/**
 * Auditoría de toda la plataforma y eventos técnicos (permiso de plataforma y MFA; cada consulta queda auditada). Solo
 * lectura, hasta 93 días por consulta, paginación sin total (`haySiguiente`).
 */
@Component({
  selector: 'app-auditoria-plataforma',
  imports: [DatePipe, ReactiveFormsModule, DatePickerComponent, IconComponent],
  template: `
    <section class="ui-card">
      <div class="flex gap-1 border-b border-line px-[1.15rem] pt-3" role="tablist">
        <button
          type="button"
          role="tab"
          class="ui-btn ui-btn-sm"
          [class.ui-btn-primary]="vista() === 'auditoria'"
          [class.ui-btn-ghost]="vista() !== 'auditoria'"
          [attr.aria-selected]="vista() === 'auditoria'"
          (click)="cambiarVista('auditoria')"
        >
          Auditoría</button
        ><button
          type="button"
          role="tab"
          class="ui-btn ui-btn-sm"
          [class.ui-btn-primary]="vista() === 'eventos'"
          [class.ui-btn-ghost]="vista() !== 'eventos'"
          [attr.aria-selected]="vista() === 'eventos'"
          (click)="cambiarVista('eventos')"
        >
          Eventos técnicos
        </button>
      </div>

      <form
        class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-2 lg:grid-cols-6"
        [formGroup]="filtros"
        (ngSubmit)="buscar()"
      >
        @if (vista() === 'auditoria') {
          <div class="ui-field">
            <label class="ui-label" for="pa-accion">Acción (inicio)</label>
            <input id="pa-accion" class="ui-input" formControlName="accion" placeholder="pago." />
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-resultado">Resultado</label>
            <select id="pa-resultado" class="ui-select" formControlName="resultado">
              <option value="">Todos</option>
              <option value="exito">Realizado</option>
              <option value="denegado">Denegado</option>
              <option value="fallido">Fallido</option>
            </select>
          </div>
        } @else {
          <div class="ui-field">
            <label class="ui-label" for="pa-origen">Origen</label>
            <select id="pa-origen" class="ui-select" formControlName="origen">
              <option value="">Todos</option>
              <option value="api">API</option>
              <option value="worker">Worker</option>
              <option value="navegador">Navegador</option>
            </select>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="pa-tipo">Tipo</label>
            <select id="pa-tipo" class="ui-select" formControlName="tipo">
              <option value="">Todos</option>
              <option value="error-no-controlado">Error no controlado</option>
              <option value="tiempo-agotado">Tiempo agotado</option>
              <option value="solicitud-lenta">Solicitud lenta</option>
              <option value="trabajo-fallido">Trabajo fallido</option>
              <option value="error-cliente">Error del navegador</option>
            </select>
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="pa-correlacion">Código de seguimiento</label>
          <input
            id="pa-correlacion"
            class="ui-input"
            formControlName="correlacion"
            autocomplete="off"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-desde">Desde</label>
          <app-date-picker
            inputId="pa-desde"
            formControlName="desde"
            [maxDate]="hoy"
            [clearable]="false"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="pa-hasta">Hasta</label>
          <app-date-picker
            inputId="pa-hasta"
            formControlName="hasta"
            [maxDate]="hoy"
            [clearable]="false"
          />
        </div>
        <div class="flex items-end">
          <button type="submit" class="ui-btn ui-btn-primary w-full" [disabled]="cargando()">
            <app-icon name="search" [size]="16" />Buscar
          </button>
        </div>
      </form>

      @if (cargando()) {
        <div class="ui-empty">Cargando…</div>
      } @else if (error(); as mensaje) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">{{ mensaje }}</div>
        </div>
      } @else if (vista() === 'auditoria') {
        @if (auditoria(); as p) {
          @if (p.items.length === 0) {
            <div class="ui-empty">Sin registros con esos filtros.</div>
          } @else {
            <div class="ui-table-wrap">
              <table class="ui-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Acción</th>
                    <th>Resultado</th>
                    <th>Usuario</th>
                    <th>Empresa</th>
                    <th>IP</th>
                    <th>Seguimiento</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of p.items; track $index) {
                    <tr>
                      <td class="whitespace-nowrap">{{ r.fecha | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                      <td>{{ texto(r.accion) }}</td>
                      <td>{{ r.resultado }}</td>
                      <td>{{ r.usuarioCorreo ?? 'Sistema' }}</td>
                      <td>{{ r.empresaRuc ?? '—' }}</td>
                      <td class="font-mono">{{ r.ip ?? '—' }}</td>
                      <td class="font-mono text-xs">{{ r.correlacion ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="ui-pager">
            <span>Página {{ p.numeroPagina }}</span>
            <div class="flex gap-1">
              <button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="p.numeroPagina <= 1"
                (click)="irA(p.numeroPagina - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />Anterior</button
              ><button
                class="ui-btn ui-btn-ghost ui-btn-sm"
                type="button"
                [disabled]="!p.haySiguiente"
                (click)="irA(p.numeroPagina + 1)"
              >
                Siguiente<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        }
      } @else if (eventos(); as p) {
        @if (p.items.length === 0) {
          <div class="ui-empty">Sin eventos con esos filtros.</div>
        } @else {
          <div class="ui-table-wrap">
            <table class="ui-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Origen</th>
                  <th>Tipo</th>
                  <th>Ruta</th>
                  <th>Estado</th>
                  <th class="is-num">ms</th>
                  <th>Mensaje</th>
                  <th>Seguimiento</th>
                </tr>
              </thead>
              <tbody>
                @for (e of p.items; track $index) {
                  <tr>
                    <td class="whitespace-nowrap">{{ e.fecha | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                    <td>{{ e.origen }}</td>
                    <td>{{ e.tipo }}</td>
                    <td class="break-all">{{ e.metodo }} {{ e.ruta }}</td>
                    <td>{{ e.codigo ?? '—' }}</td>
                    <td class="is-num">{{ e.duracionMs ?? '—' }}</td>
                    <td class="break-words">{{ e.mensaje }}</td>
                    <td class="font-mono text-xs">{{ e.correlacion ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <div class="ui-pager">
          <span>Página {{ p.numeroPagina }}</span>
          <div class="flex gap-1">
            <button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="p.numeroPagina <= 1"
              (click)="irA(p.numeroPagina - 1)"
            >
              <app-icon name="chevron-left" [size]="16" />Anterior</button
            ><button
              class="ui-btn ui-btn-ghost ui-btn-sm"
              type="button"
              [disabled]="!p.haySiguiente"
              (click)="irA(p.numeroPagina + 1)"
            >
              Siguiente<app-icon name="chevron-right" [size]="16" />
            </button>
          </div>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditoriaPlataformaComponent {
  private readonly api = inject(PlataformaApi);

  protected readonly hoy = hoyPeru();
  protected readonly vista = signal<'auditoria' | 'eventos'>('auditoria');
  protected readonly filtros = inject(NonNullableFormBuilder).group({
    accion: '',
    resultado: '',
    origen: '',
    tipo: '',
    correlacion: '',
    desde: sumarDias(this.hoy, -7),
    hasta: this.hoy,
  });
  protected readonly auditoria = signal<PaginaConsulta<RegistroAuditoriaPlataforma> | null>(null);
  protected readonly eventos = signal<PaginaConsulta<EventoTecnico> | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  private numeroPagina = 1;

  constructor() {
    this.cargar();
  }

  protected texto(accion: string): string {
    return TEXTO_ACCION[accion] ?? accion;
  }

  protected cambiarVista(vista: 'auditoria' | 'eventos'): void {
    this.vista.set(vista);
    this.buscar();
  }

  protected buscar(): void {
    this.numeroPagina = 1;
    this.cargar();
  }

  protected irA(numero: number): void {
    this.numeroPagina = numero;
    this.cargar();
  }

  private cargar(): void {
    const f = this.filtros.getRawValue();
    if (f.desde && f.hasta && f.desde > f.hasta) {
      this.error.set('La fecha "Desde" debe ser anterior o igual a "Hasta".');
      return;
    }
    // Días completos en hora de Perú (UTC−5).
    const filtros = {
      ...f,
      desde: f.desde ? `${f.desde}T05:00:00Z` : null,
      hasta: f.hasta ? `${sumarDias(f.hasta, 1)}T05:00:00Z` : null,
      numeroPagina: this.numeroPagina,
      tamano: TAMANO,
    };
    this.cargando.set(true);
    this.error.set(null);
    const error = (e: unknown) => {
      this.error.set(mensajeDeError(e, 'No pudimos consultar. Revisa tu acceso de plataforma.'));
      this.cargando.set(false);
    };
    if (this.vista() === 'auditoria') {
      this.api.auditoria({ ...filtros, origen: null, tipo: null }).subscribe({
        next: (p) => {
          this.auditoria.set(p);
          this.cargando.set(false);
        },
        error,
      });
    } else {
      this.api.eventosTecnicos({ ...filtros, accion: null, resultado: null }).subscribe({
        next: (p) => {
          this.eventos.set(p);
          this.cargando.set(false);
        },
        error,
      });
    }
  }
}
