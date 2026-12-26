import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PanelEmpresa, ResumenEmpresaPanel } from '../../../../core/models/panel.model';
import { PERMISOS } from '../../../../core/models/permisos';
import { CertificadoApi } from '../../../../core/services/api/certificado.api';
import { PanelApi } from '../../../../core/services/api/panel.api';
import { SeriesApi } from '../../../../core/services/api/series.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { CapacidadesPlanService } from '../../../../core/services/suscripcion/capacidades-plan.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import {
  avisarRenovacion,
  diasParaVencer,
  fechaVencimiento,
  textoVencimiento,
} from '../../../../core/utils/renovacion';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Panel principal alimentado por datos reales de la API. */
@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, IconComponent],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  protected readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PanelApi);
  private readonly seriesApi = inject(SeriesApi);
  private readonly certificadoApi = inject(CertificadoApi);
  private readonly capacidades = inject(CapacidadesPlanService);

  protected readonly permisos = PERMISOS;
  protected readonly panel = signal<PanelEmpresa | null>(null);
  protected readonly multiempresa = signal<ResumenEmpresaPanel[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly cargando = signal(true);
  protected readonly saludo = saludoSegunHora(new Date().getHours());
  protected readonly semana = computed(() => {
    const ventas = this.panel()?.ventasSemana ?? [];
    const maximo = Math.max(...ventas.map((venta) => venta.total), 1);
    return ventas.map((venta) => ({ ...venta, alto: Math.round((venta.total / maximo) * 100) }));
  });

  /**
   * Lo que falta para emitir (series de factura y boleta, certificado digital), para quien administra la empresa: lo
   * que se dejó para después en el asistente de inicio se recuerda aquí hasta completarlo.
   */
  protected readonly faltantes = signal<string[]>([]);

  /** Aviso de renovación para quien administra la empresa, desde 7 días antes del fin del período pagado. */
  protected readonly renovacion = computed(() => {
    const plan = this.capacidades.plan();
    const dias = diasParaVencer(plan);
    if (!plan?.fechaFin || !avisarRenovacion(dias) || !this.puede(PERMISOS.empresaEditar)) {
      return null;
    }
    return { texto: textoVencimiento(dias), fecha: fechaVencimiento(plan.fechaFin) };
  });

  constructor() {
    this.revisarConfiguracion();
    this.cargar();
  }

  protected puede(permiso: string): boolean {
    return this.auth.tienePermiso(permiso);
  }

  protected recargar(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.api.obtenerEmpresa().subscribe({
      next: (panel) => {
        this.panel.set(panel);
        this.cargando.set(false);
      },
      error: (error) => {
        this.error.set(mensajeDeError(error));
        this.cargando.set(false);
      },
    });
    this.api
      .obtenerMultiempresa()
      .subscribe({ next: (empresas) => this.multiempresa.set(empresas) });
  }

  private revisarConfiguracion(): void {
    if (!this.session.empresaActiva() || !this.puede(PERMISOS.empresaEditar)) {
      return;
    }
    const faltan = new Set<string>();
    const publicar = () => this.faltantes.set([...faltan]);
    this.seriesApi.listar().subscribe({
      next: (series) => {
        const tipos = new Set(series.filter((s) => s.activo).map((s) => s.tipoDocumento));
        if (!tipos.has('01') || !tipos.has('03')) faltan.add('las series de facturas y boletas');
        publicar();
      },
    });
    this.certificadoApi.obtener().subscribe({
      next: (c) => {
        if (!c.configurada) faltan.add('el certificado digital y tu clave SOL');
        publicar();
      },
    });
  }
}

/** Saludo según la hora local. */
export function saludoSegunHora(hora: number): string {
  if (hora >= 5 && hora < 12) {
    return 'Buenos días';
  }
  return hora >= 12 && hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}
