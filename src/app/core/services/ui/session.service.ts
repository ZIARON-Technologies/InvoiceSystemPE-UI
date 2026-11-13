import { Injectable, computed, inject } from '@angular/core';

import { iniciales } from '../../utils/texto';
import { AuthService } from '../auth/auth.service';

/**
 * Datos de la sesión listos para mostrar en el layout (nombre, iniciales, empresa activa).
 * La sesión en sí la maneja `AuthService`.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);

  readonly usuario = this.auth.usuario;
  /** Empresa activa: todo lo que se emite o consulta es de esta empresa. null si aún no tiene ninguna. */
  readonly empresaActiva = this.auth.empresa;
  /** Empresas a las que tiene acceso (con más de una se muestra "Cambiar de empresa"). */
  readonly totalEmpresas = this.auth.totalEmpresas;

  readonly nombres = computed(() => this.usuario()?.nombres ?? '');
  readonly nombreCompleto = computed(() => {
    const usuario = this.usuario();
    return usuario ? `${usuario.nombres} ${usuario.apellidos}` : '';
  });
  readonly iniciales = computed(() => iniciales(this.nombreCompleto()));
  readonly inicialesEmpresa = computed(() => iniciales(this.empresaActiva()?.razonSocial ?? ''));
  /** Perfil en la empresa activa, para mostrar bajo el nombre ("Solo lectura"). */
  readonly rolTexto = computed(() => this.empresaActiva()?.perfil ?? 'Sin empresa');
}
