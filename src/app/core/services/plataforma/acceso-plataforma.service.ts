import { Injectable, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { PlataformaApi } from '../api/plataforma.api';
import { AuthService } from '../auth/auth.service';

/**
 * Permisos de plataforma vigentes del usuario de la sesión. Solo deciden qué se muestra; la API vuelve a comprobarlos
 * (y exige MFA) en cada llamada. Se consultan una vez por usuario y se olvidan al cerrar sesión.
 */
@Injectable({ providedIn: 'root' })
export class AccesoPlataformaService {
  private readonly api = inject(PlataformaApi);
  private readonly auth = inject(AuthService);
  private readonly codigos = signal<ReadonlySet<string>>(new Set());
  private usuarioConsultado: string | null = null;
  private consulta: Promise<ReadonlySet<string>> | null = null;

  /** Permisos de plataforma conocidos (vacío mientras no se consulten o si no tiene). */
  readonly permisos = this.codigos.asReadonly();

  constructor() {
    effect(() => {
      const usuario = this.auth.usuario()?.idPublico ?? null;
      if (usuario !== this.usuarioConsultado) {
        this.usuarioConsultado = usuario;
        this.codigos.set(new Set());
        this.consulta = null;
        if (usuario) {
          void this.cargar();
        }
      }
    });
  }

  /** Comprueba un permiso consultando a la API si aún no se hizo (para los guards de ruta). */
  async tiene(permiso: string): Promise<boolean> {
    return (await this.cargar()).has(permiso);
  }

  private cargar(): Promise<ReadonlySet<string>> {
    this.consulta ??= firstValueFrom(this.api.misPermisos())
      .then((codigos) => {
        const conjunto: ReadonlySet<string> = new Set(codigos);
        this.codigos.set(conjunto);
        return conjunto;
      })
      .catch(() => {
        this.consulta = null;
        return new Set<string>();
      });
    return this.consulta;
  }
}
