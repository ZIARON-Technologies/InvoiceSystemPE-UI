import { Injectable, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { PlatformApi } from '../api/platform.api';
import { AuthService } from '../auth/auth.service';

/**
 * Permisos de plataforma vigentes del usuario de la sesión. Solo deciden qué se muestra; la API vuelve a comprobarlos
 * (y exige MFA) en cada llamada. Se consultan una vez por usuario y se olvidan al cerrar sesión.
 */
@Injectable({ providedIn: 'root' })
export class PlatformAccessService {
  private readonly api = inject(PlatformApi);
  private readonly auth = inject(AuthService);
  private readonly codes = signal<ReadonlySet<string>>(new Set());
  private queriedUser: string | null = null;
  private query: Promise<ReadonlySet<string>> | null = null;

  /** Permisos de plataforma conocidos (vacío mientras no se consulten o si no tiene). */
  readonly permissions = this.codes.asReadonly();

  constructor() {
    effect(() => {
      const user = this.auth.user()?.publicId ?? null;
      if (user !== this.queriedUser) {
        this.queriedUser = user;
        this.codes.set(new Set());
        this.query = null;
        if (user) {
          void this.load();
        }
      }
    });
  }

  /** Comprueba un permiso consultando a la API si aún no se hizo (para los guards de ruta). */
  async has(permission: string): Promise<boolean> {
    return (await this.load()).has(permission);
  }

  private load(): Promise<ReadonlySet<string>> {
    this.query ??= firstValueFrom(this.api.myPermissions())
      .then((codes) => {
        const set: ReadonlySet<string> = new Set(codes);
        this.codes.set(set);
        return set;
      })
      .catch(() => {
        this.query = null;
        return new Set<string>();
      });
    return this.query;
  }
}
