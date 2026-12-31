import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of, tap } from 'rxjs';

import { PlanStatus, SubscriptionApi } from '../api/subscription.api';
import { AuthService } from '../auth/auth.service';

/** Capacidades vigentes del plan para la empresa activa. Nunca sustituye las validaciones de la API. */
@Injectable({ providedIn: 'root' })
export class PlanCapacitiesService {
  private readonly api = inject(SubscriptionApi);
  private readonly auth = inject(AuthService);
  private readonly status = signal<PlanStatus | null>(null);
  private queriedCompany: string | null = null;
  private currentRequest = 0;

  /** Plan y consumo de la empresa activa (null mientras carga o si no se pudo consultar). */
  readonly plan = this.status.asReadonly();

  /** Indica si la empresa activa tiene contratado el acceso a la API pública. */
  readonly allowsApi = computed(
    () =>
      this.status()?.allowsApi === true &&
      this.queriedCompany === this.auth.company()?.publicId,
  );

  constructor() {
    effect(() => {
      const companyId = this.auth.company()?.publicId ?? null;
      this.status.set(null);
      this.queriedCompany = companyId;
      if (!companyId) {
        return;
      }

      const request = ++this.currentRequest;
      this.api.get().subscribe({
        next: (status) => {
          if (request === this.currentRequest && companyId === this.auth.company()?.publicId) {
            this.status.set(status);
          }
        },
        error: () => {
          if (request === this.currentRequest) {
            this.status.set(null);
          }
        },
      });
    });
  }

  /** Consulta el plan antes de abrir una ruta protegida, evitando confiar solo en el menú. */
  async canUseApi(): Promise<boolean> {
    const companyId = this.auth.company()?.publicId;
    if (!companyId) {
      return false;
    }
    if (this.queriedCompany === companyId && this.status()) {
      return this.allowsApi();
    }

    const status = await firstValueFrom(
      this.api.get().pipe(
        tap((response) => {
          if (companyId === this.auth.company()?.publicId) {
            this.queriedCompany = companyId;
            this.status.set(response);
          }
        }),
        catchError(() => of(null)),
      ),
    );
    return status?.allowsApi === true && companyId === this.auth.company()?.publicId;
  }
}
