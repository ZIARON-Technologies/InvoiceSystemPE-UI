import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import {
  GRUPOS_ACCION,
  PaginaAuditoria,
  RegistroAuditoria,
  TEXTO_ACCION,
  referenciaAuditoria,
} from '../../../../core/models/auditoria.model';
import { UsuarioEmpresa } from '../../../../core/models/seguridad.model';
import { AuditoriaApi } from '../../../../core/services/api/auditoria.api';
import { SeguridadApi } from '../../../../core/services/api/seguridad.api';
import { descargarTexto, marcaDeTiempo } from '../../../../core/utils/archivos';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { hoyPeru, sumarDias } from '../../../../core/utils/fechas';
import { DatePickerComponent } from '../../../../shared/components/date-picker';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Registros por página. */
const TAMANO = 25;

/**
 * Actividad de la empresa (Seguridad): quién emitió, anuló, cambió series, datos o accesos, y los intentos sin
 * permiso. Solo lectura. La API pide confirmar la identidad (lo resuelve `authInterceptor`), limita la consulta a la
 * empresa activa y a 93 días, y no muestra la IP de las personas.
 */
@Component({
  selector: 'app-actividad-empresa',
  imports: [DatePipe, ReactiveFormsModule, DatePickerComponent, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="actividad-empresa-titulo">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="actividad-empresa-titulo">Actividad de la empresa</h2>
          <div class="ui-card-subtitle">
            Qué se hizo, quién lo hizo y cuándo. Puedes revisar hasta 93 días por consulta.
          </div>
        </div>
      </div>

      <form
        class="grid gap-3 border-b border-line p-[1.15rem] sm:grid-cols-2 lg:grid-cols-6"
        [formGroup]="filtros"
        (ngSubmit)="buscar()"
      >
        <div class="ui-field">
          <label class="ui-label" for="actividad-tipo">Qué buscar</label>
          <select id="actividad-tipo" class="ui-select" formControlName="accion">
            <option value="">Toda la actividad</option>
            @for (grupo of grupos; track grupo.valor) {
              <option [value]="grupo.valor">{{ grupo.texto }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="actividad-usuario">Quién</label>
          <select id="actividad-usuario" class="ui-select" formControlName="usuarioId">
            <option value="">Todas las personas</option>
            @for (u of usuarios(); track u.idPublico) {
              <option [value]="u.idPublico">{{ u.nombres }} {{ u.apellidoPaterno }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="actividad-resultado">Resultado</label>
          <select id="actividad-resultado" class="ui-select" formControlName="resultado">
            <option value="">Todos</option>
            <option value="exito">Realizado</option>
            <option value="denegado">Sin permiso</option>
            <option value="fallido">No se completó</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="actividad-desde">Desde</label>
          <app-date-picker
            inputId="actividad-desde"
            formControlName="desde"
            [maxDate]="hoy"
            [clearable]="false"
          />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="actividad-hasta">Hasta</label>
          <app-date-picker
            inputId="actividad-hasta"
            formControlName="hasta"
            [maxDate]="hoy"
            [clearable]="false"
          />
        </div>
        <div class="flex items-end gap-2">
          <button type="submit" class="ui-btn ui-btn-primary flex-1" [disabled]="cargando()">
            <app-icon name="search" [size]="16" />Buscar
          </button>
          <button
            type="button"
            class="ui-btn ui-btn-ghost"
            title="Descargar en Excel (CSV) la actividad con estos filtros"
            aria-label="Descargar en Excel"
            [disabled]="cargando() || exportando()"
            (click)="exportar()"
          >
            <app-icon
              [name]="exportando() ? 'loader-circle' : 'download'"
              [size]="16"
              [class.ui-spin]="exportando()"
            />
          </button>
        </div>
      </form>

      @if (cargando()) {
        <div class="ui-empty">
          <app-icon name="loader-circle" [size]="20" class="ui-spin" />Cargando la actividad…
        </div>
      } @else if (error(); as mensaje) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err" role="alert">
            <app-icon name="circle-alert" [size]="17" /><span>{{ mensaje }}</span>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="cargar()">
              Reintentar
            </button>
          </div>
        </div>
      } @else if (pagina(); as p) {
        @if (p.items.length === 0) {
          <div class="ui-empty">No hay actividad con esos filtros.</div>
        } @else {
          <ul class="m-0 flex list-none flex-col p-0">
            @for (registro of p.items; track $index) {
              <li
                class="flex items-start gap-3 border-b border-line px-[1.15rem] py-3 last:border-b-0"
              >
                <span
                  class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full"
                  [class]="
                    registro.resultado === 'exito'
                      ? 'bg-surface-2 text-muted'
                      : 'bg-warn-bg text-warn'
                  "
                  ><app-icon
                    [name]="registro.resultado === 'exito' ? 'circle-check' : 'shield-alert'"
                    [size]="16"
                /></span>
                <div class="min-w-0 flex-1">
                  <span class="block break-words"
                    >{{ descripcion(registro) }}
                    @if (referencia(registro); as ref) {
                      <strong class="font-medium">{{ ref }}</strong>
                    }
                  </span>
                  <span class="text-xs break-words text-dim">
                    {{ registro.fecha | date: 'dd/MM/yyyy HH:mm' }}
                    · {{ registro.usuarioCorreo ?? 'Proceso automático' }}
                    @if (registro.resultado === 'denegado') {
                      · Sin permiso
                    } @else if (registro.resultado === 'fallido') {
                      · No se completó
                    }
                  </span>
                </div>
              </li>
            }
          </ul>
          <div class="ui-pager">
            <span>Página {{ p.numeroPagina }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="ui-btn ui-btn-ghost ui-btn-sm"
                [disabled]="p.numeroPagina <= 1"
                (click)="irA(p.numeroPagina - 1)"
              >
                <app-icon name="chevron-left" [size]="16" />Anterior
              </button>
              <button
                type="button"
                class="ui-btn ui-btn-ghost ui-btn-sm"
                [disabled]="!p.haySiguiente"
                (click)="irA(p.numeroPagina + 1)"
              >
                Siguiente<app-icon name="chevron-right" [size]="16" />
              </button>
            </div>
          </div>
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActividadEmpresaComponent {
  private readonly api = inject(AuditoriaApi);
  private readonly seguridad = inject(SeguridadApi);
  protected readonly usuarios = signal<UsuarioEmpresa[]>([]);
  protected readonly exportando = signal(false);

  protected readonly grupos = GRUPOS_ACCION;
  protected readonly hoy = hoyPeru();
  protected readonly filtros = inject(NonNullableFormBuilder).group({
    accion: '',
    usuarioId: '',
    resultado: '',
    desde: sumarDias(this.hoy, -7),
    hasta: this.hoy,
  });

  protected readonly pagina = signal<PaginaAuditoria<RegistroAuditoria> | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  private numeroPagina = 1;

  constructor() {
    this.cargar();
    // Para filtrar por persona; si no se pueden listar, el filtro queda solo con "Todas".
    this.seguridad
      .usuarios()
      .subscribe({ next: (u) => this.usuarios.set(u), error: () => undefined });
  }

  protected referencia(registro: RegistroAuditoria): string {
    return referenciaAuditoria(registro);
  }

  /** Descarga en CSV (Excel) hasta 1 000 registros con los filtros actuales. */
  protected exportar(): void {
    const filas: RegistroAuditoria[] = [];
    this.exportando.set(true);
    const pagina = (numero: number) => {
      this.api.actividad({ ...this.consulta(), numeroPagina: numero, tamano: 100 }).subscribe({
        next: (p) => {
          filas.push(...p.items);
          if (p.haySiguiente && numero < 10) {
            pagina(numero + 1);
            return;
          }
          this.exportando.set(false);
          const celda = (valor: string) => `"${valor.replace(/"/g, '""')}"`;
          const lineas = filas.map((r) =>
            [
              new Date(r.fecha).toLocaleString('es-PE'),
              r.usuarioCorreo ?? 'Proceso automático',
              this.descripcion(r),
              this.referencia(r),
              r.resultado === 'exito'
                ? 'Realizado'
                : r.resultado === 'denegado'
                  ? 'Sin permiso'
                  : 'No se completó',
            ]
              .map(celda)
              .join(';'),
          );
          descargarTexto(
            `Actividad_${marcaDeTiempo()}.csv`,
            `\uFEFFFecha;Quién;Acción;Detalle;Resultado\r\n${lineas.join('\r\n')}`,
          );
        },
        error: (error: unknown) => {
          this.exportando.set(false);
          this.error.set(mensajeDeError(error, 'No pudimos descargar la actividad.'));
        },
      });
    };
    pagina(1);
  }

  /** Filtros de la consulta (días completos en hora de Perú). */
  private consulta() {
    const { accion, usuarioId, resultado, desde, hasta } = this.filtros.getRawValue();
    return {
      accion,
      usuarioId,
      resultado,
      desde: desde ? `${desde}T05:00:00Z` : null,
      hasta: hasta ? `${sumarDias(hasta, 1)}T05:00:00Z` : null,
    };
  }

  protected buscar(): void {
    this.numeroPagina = 1;
    this.cargar();
  }

  protected irA(numero: number): void {
    this.numeroPagina = numero;
    this.cargar();
  }

  protected descripcion(registro: RegistroAuditoria): string {
    return TEXTO_ACCION[registro.accion] ?? registro.accion;
  }

  protected cargar(): void {
    const { desde, hasta } = this.filtros.getRawValue();
    if (desde && hasta && desde > hasta) {
      this.error.set('La fecha "Desde" debe ser anterior o igual a "Hasta".');
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.api
      .actividad({
        // Días completos en hora de Perú (UTC−5): de 00:00 de "desde" a 00:00 del día siguiente a "hasta".
        ...this.consulta(),
        numeroPagina: this.numeroPagina,
        tamano: TAMANO,
      })
      .subscribe({
        next: (pagina) => {
          this.pagina.set(pagina);
          this.cargando.set(false);
        },
        error: (error: unknown) => {
          this.error.set(mensajeDeError(error, 'No pudimos cargar la actividad de la empresa.'));
          this.cargando.set(false);
        },
      });
  }
}
