import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';

/** Consumo y capacidades del plan aplicado a la empresa activa. */
export interface EstadoPlan {
  codigo: string;
  nombre: string;
  estado: 'Prueba' | 'Activa' | 'Vencida' | 'Cancelada' | 'Suspendida';
  finPrueba: string | null;
  fechaFin: string | null;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  empresasUsadas: number;
  usuariosUsados: number;
  comprobantesMesUsados: number;
  /** Ciclo del período pagado vigente; nulo sin período pagado. */
  ciclo: 'Mensual' | 'Anual' | null;
  /** El período vigente proviene de un plan a medida. */
  personalizado: boolean;
}

/** Plan disponible para comparar en la pantalla comercial. */
export interface PlanDisponible {
  codigo: string;
  nombre: string;
  descripcion: string;
  precioMensual: number;
  precioAnual: number;
  recomendado: boolean;
  maxEmpresas: number | null;
  maxUsuarios: number | null;
  maxComprobantesMes: number | null;
  permiteApi: boolean;
  beneficios: string[];
}

/** Consulta el plan activo y el catálogo comercial. */
@Injectable({ providedIn: 'root' })
export class SuscripcionApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el plan y los consumos de la cuenta dueña de la empresa activa. */
  obtener(): Observable<EstadoPlan> {
    return this.http.get<EstadoPlan>(API.plan);
  }

  /** Lista los planes que el usuario puede comparar. */
  listarPlanes(): Observable<PlanDisponible[]> {
    return this.http.get<PlanDisponible[]>(API.planesCatalogo);
  }
}
