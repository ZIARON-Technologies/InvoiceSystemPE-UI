import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import {
  ResetAccess,
  NewAccessData,
  AccessRoleData,
  PermissionModule,
  AccessRole,
  AddedUser,
  CompanyUserSummary,
} from '../../models/security.model';

/** Perfiles y usuarios de la empresa activa (requiere el permiso seguridad.administrar). */
@Injectable({ providedIn: 'root' })
export class SecurityApi {
  private readonly http = inject(HttpClient);

  permissions(): Observable<PermissionModule[]> {
    return this.http.get<PermissionModule[]>(API.security.permissions);
  }

  roles(): Observable<AccessRole[]> {
    return this.http.get<AccessRole[]>(API.security.roles);
  }

  createRole(data: AccessRoleData): Observable<AccessRole> {
    return this.http.post<AccessRole>(API.security.roles, data);
  }

  updateRole(publicId: string, data: AccessRoleData): Observable<AccessRole> {
    return this.http.put<AccessRole>(`${API.security.roles}/${publicId}`, data);
  }

  deleteRole(publicId: string): Observable<void> {
    return this.http.delete(`${API.security.roles}/${publicId}`).pipe(map(() => undefined));
  }

  users(): Observable<CompanyUserSummary[]> {
    return this.http.get<CompanyUserSummary[]>(API.security.users);
  }

  addUser(data: NewAccessData): Observable<AddedUser> {
    return this.http.post<AddedUser>(API.security.users, data);
  }

  updateAccess(
    publicId: string,
    data: { publicIdRole: string; active: boolean },
  ): Observable<CompanyUserSummary> {
    return this.http.put<CompanyUserSummary>(`${API.security.users}/${publicId}`, data);
  }

  /**
   * Para quien perdió su contraseña o su teléfono: contraseña temporal nueva, verificación en dos pasos apagada y
   * sesiones cerradas. Acción crítica: la API puede pedir confirmar la identidad (lo resuelve `authInterceptor`).
   */
  resetAccess(publicId: string): Observable<ResetAccess> {
    return this.http.post<ResetAccess>(
      `${API.security.users}/${publicId}/reset-access`,
      null,
    );
  }

  /** Baja lógica: la persona deja de entrar a la empresa, pero su historial (comprobantes, auditoría) se conserva. */
  removeAccess(publicId: string): Observable<void> {
    return this.http.delete(`${API.security.users}/${publicId}`).pipe(map(() => undefined));
  }
}
