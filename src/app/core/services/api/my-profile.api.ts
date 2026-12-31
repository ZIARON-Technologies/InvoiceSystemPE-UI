import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { PasswordChange, ProfileData, UserProfile } from '../../models/my-profile.model';

/** "Mi perfil" y cambio de contraseña. */
@Injectable({ providedIn: 'root' })
export class MyProfileApi {
  private readonly http = inject(HttpClient);

  get(): Observable<UserProfile> {
    return this.http.get<UserProfile>(API.myProfile);
  }

  update(data: ProfileData): Observable<UserProfile> {
    return this.http.put<UserProfile>(API.myProfile, data);
  }

  /** Cierra las sesiones de otros navegadores; la de este se mantiene. */
  changePassword(change: PasswordChange): Observable<void> {
    return this.http.post(API.auth.changePassword, change).pipe(map(() => undefined));
  }
}
