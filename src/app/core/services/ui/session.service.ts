import { Injectable, computed, inject } from '@angular/core';

import { initial, fullName } from '../../utils/text';
import { AuthService } from '../auth/auth.service';

import { tx } from '../../i18n/tx';
/**
 * Datos de la sesión listos para mostrar en el layout (nombre, iniciales, empresa activa).
 * La sesión en sí la maneja `AuthService`.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);

  readonly user = this.auth.user;
  /** Empresa activa: todo lo que se emite o consulta es de esta empresa. null si aún no tiene ninguna. */
  readonly activeCompany = this.auth.company;
  /** Empresas a las que tiene acceso (con más de una se muestra "Cambiar de empresa"). */
  readonly companiesTotal = this.auth.companiesTotal;

  readonly names = computed(() => this.user()?.names ?? '');
  readonly fullName = computed(() => {
    const user = this.user();
    return user ? fullName(user) : '';
  });
  readonly initial = computed(() => initial(this.fullName()));
  readonly companyInitial = computed(() => initial(this.activeCompany()?.legalName ?? ''));
  /** Perfil en la empresa activa, para mostrar bajo el nombre ("Solo lectura"). */
  readonly textRole = computed(() => this.activeCompany()?.role ?? tx('core.noCompany'));
}
