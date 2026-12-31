import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of, tap } from 'rxjs';

import { EstadoPlan, SuscripcionApi } from '../api/suscripcion.api';
import { AuthService } from '../auth/auth.service';

/** Capacidades vigentes del plan para la empresa activa. Nunca sustituye las validaciones de la API. */
@Injectable({ providedIn: 'root' })
export class CapacidadesPlanService {
  private readonly api = inject(SuscripcionApi);
  private readonly auth = inject(AuthService);
  private readonly estado = signal<EstadoPlan | null>(null);
  private empresaConsultada: string | null = null;
  private solicitudActual = 0;

  /** Plan y consumo de la empresa activa (null mientras carga o si no se pudo consultar). */
  readonly plan = this.estado.asReadonly();

  /** Indica si la empresa activa tiene contratado el acceso a la API pública. */
  readonly permiteApi = computed(
    () =>
      this.estado()?.permiteApi === true &&
      this.empresaConsultada === this.auth.empresa()?.idPublico,
  );

  constructor() {
    effect(() => {
      const empresaId = this.auth.empresa()?.idPublico ?? null;
      this.estado.set(null);
      this.empresaConsultada = empresaId;
      if (!empresaId) {
        return;
      }

      const solicitud = ++this.solicitudActual;
      this.api.obtener().subscribe({
        next: (estado) => {
          if (solicitud === this.solicitudActual && empresaId === this.auth.empresa()?.idPublico) {
            this.estado.set(estado);
          }
        },
        error: () => {
          if (solicitud === this.solicitudActual) {
            this.estado.set(null);
          }
        },
      });
    });
  }

  /** Consulta el plan antes de abrir una ruta protegida, evitando confiar solo en el menú. */
  async puedeUsarApi(): Promise<boolean> {
    const empresaId = this.auth.empresa()?.idPublico;
    if (!empresaId) {
      return false;
    }
    if (this.empresaConsultada === empresaId && this.estado()) {
      return this.permiteApi();
    }

    const estado = await firstValueFrom(
      this.api.obtener().pipe(
        tap((respuesta) => {
          if (empresaId === this.auth.empresa()?.idPublico) {
            this.empresaConsultada = empresaId;
            this.estado.set(respuesta);
          }
        }),
        catchError(() => of(null)),
      ),
    );
    return estado?.permiteApi === true && empresaId === this.auth.empresa()?.idPublico;
  }
}
