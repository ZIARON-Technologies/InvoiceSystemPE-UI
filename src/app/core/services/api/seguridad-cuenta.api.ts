import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import {
  CanalVerificacion,
  CodigosRecuperacion,
  ConfiguracionMfa,
  EstadoSeguridad,
  EventoSeguridad,
  TokenReautenticado,
} from '../../models/seguridad-cuenta.model';

/** Centro de seguridad de la cuenta: estado y verificación en dos pasos (no depende de la empresa activa). */
@Injectable({ providedIn: 'root' })
export class SeguridadCuentaApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el estado actual de las protecciones configuradas en la cuenta. */
  estado(): Observable<EstadoSeguridad> {
    return this.http.get<EstadoSeguridad>(API.perfilSeguridad.estado);
  }

  /** Genera la clave y el QR. La verificación queda apagada hasta confirmar el primer código. */
  iniciarMfa(): Observable<ConfiguracionMfa> {
    return this.http.post<ConfiguracionMfa>(API.perfilSeguridad.iniciarMfa, null);
  }

  /** Confirma el primer código TOTP y devuelve los códigos de recuperación de una sola visualización. */
  confirmarMfa(codigo: string): Observable<CodigosRecuperacion> {
    return this.http.post<CodigosRecuperacion>(API.perfilSeguridad.confirmarMfa, { codigo });
  }

  /** Reemplaza los códigos de recuperación; los anteriores dejan de servir. */
  regenerarCodigos(codigo: string): Observable<CodigosRecuperacion> {
    return this.http.post<CodigosRecuperacion>(API.perfilSeguridad.codigosRecuperacion, { codigo });
  }

  /** Desactiva la verificación en dos pasos tras confirmar contraseña y código. */
  desactivarMfa(claveActual: string, codigo: string): Observable<void> {
    return this.http
      .post(API.perfilSeguridad.desactivarMfa, { claveActual, codigo })
      .pipe(map(() => undefined));
  }

  /** Envía un código al celular del perfil. Devuelve el destino enmascarado ("••• ••• 321"). */
  enviarCodigoTelefono(canal: CanalVerificacion): Observable<string> {
    return this.http
      .post<{ destino: string }>(API.perfilSeguridad.telefonoCodigo, { canal })
      .pipe(map((r) => r.destino));
  }

  /** Confirma el código recibido y marca el celular como respaldo verificado. */
  verificarTelefono(codigo: string): Observable<void> {
    return this.http
      .post(API.perfilSeguridad.telefonoVerificar, { codigo })
      .pipe(map(() => undefined));
  }

  /** Últimos eventos de seguridad de la cuenta (inicios de sesión, cambios, bloqueos). */
  actividad(): Observable<EventoSeguridad[]> {
    return this.http.get<EventoSeguridad[]>(API.perfilSeguridad.actividad);
  }

  /** Confirma la identidad para una acción crítica: devuelve un token marcado por unos minutos. */
  reautenticar(clave: string, codigo: string | null): Observable<TokenReautenticado> {
    return this.http.post<TokenReautenticado>(API.perfilSeguridad.reautenticar, { clave, codigo });
  }
}
