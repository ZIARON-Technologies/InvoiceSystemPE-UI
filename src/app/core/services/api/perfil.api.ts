import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import { CambioClave, DatosPerfil, PerfilUsuario } from '../../models/perfil.model';

/** "Mi perfil" y cambio de contraseña. */
@Injectable({ providedIn: 'root' })
export class PerfilApi {
  private readonly http = inject(HttpClient);

  obtener(): Observable<PerfilUsuario> {
    return this.http.get<PerfilUsuario>(API.perfil);
  }

  actualizar(datos: DatosPerfil): Observable<PerfilUsuario> {
    return this.http.put<PerfilUsuario>(API.perfil, datos);
  }

  /** Cierra las sesiones de otros navegadores; la de este se mantiene. */
  cambiarClave(cambio: CambioClave): Observable<void> {
    return this.http.post(API.auth.cambiarClave, cambio).pipe(map(() => undefined));
  }
}
