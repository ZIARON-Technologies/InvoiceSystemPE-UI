import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { PasswordChange, RoleData, UserRole } from '../../models/my-profile.model';

/** "Mi perfil" y cambio de contraseña. */
@Injectable({ providedIn: 'root' })
export class RoleApi {
  private readonly http = inject(HttpClient);

  get(): Observable<UserRole> {
    return this.http.get<UserRole>(API.role);
  }

  update(data: RoleData): Observable<UserRole> {
    return this.http.put<UserRole>(API.role, data);
  }

  /** Cierra las sesiones de otros navegadores; la de este se mantiene. */
  changePassword(change: PasswordChange): Observable<void> {
    return this.http.post(API.auth.changePassword, change).pipe(map(() => undefined));
  }
}
