import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../config/api.config';
import {
  VerificationChannel,
  RecoveryCodes,
  MfaSettings,
  SecurityStatus,
  SecurityEvent,
  ReauthenticatedToken,
} from '../../models/account-security.model';

/** Centro de seguridad de la cuenta: estado y verificación en dos pasos (no depende de la empresa activa). */
@Injectable({ providedIn: 'root' })
export class AccountSecurityApi {
  private readonly http = inject(HttpClient);

  /** Obtiene el estado actual de las protecciones configuradas en la cuenta. */
  status(): Observable<SecurityStatus> {
    return this.http.get<SecurityStatus>(API.securityRole.status);
  }

  /** Genera la clave y el QR. La verificación queda apagada hasta confirmar el primer código. */
  startMfa(): Observable<MfaSettings> {
    return this.http.post<MfaSettings>(API.securityRole.startMfa, null);
  }

  /** Confirma el primer código TOTP y devuelve los códigos de recuperación de una sola visualización. */
  confirmMfa(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(API.securityRole.confirmMfa, { code });
  }

  /** Reemplaza los códigos de recuperación; los anteriores dejan de servir. */
  regenerateCodes(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(API.securityRole.recoveryCodes, { code });
  }

  /** Desactiva la verificación en dos pasos tras confirmar contraseña y código. */
  deactivateMfa(currentPassword: string, code: string): Observable<void> {
    return this.http
      .post(API.securityRole.deactivateMfa, { currentPassword, code })
      .pipe(map(() => undefined));
  }

  /** Envía un código al celular del perfil. Devuelve el destino enmascarado ("••• ••• 321"). */
  sendPhoneCode(channel: VerificationChannel): Observable<string> {
    return this.http
      .post<{ destination: string }>(API.securityRole.codePhone, { channel })
      .pipe(map((r) => r.destination));
  }

  /** Confirma el código recibido y marca el celular como respaldo verificado. */
  verifyPhone(code: string): Observable<void> {
    return this.http
      .post(API.securityRole.phoneVerify, { code })
      .pipe(map(() => undefined));
  }

  /** Últimos eventos de seguridad de la cuenta (inicios de sesión, cambios, bloqueos). */
  activity(): Observable<SecurityEvent[]> {
    return this.http.get<SecurityEvent[]>(API.securityRole.activity);
  }

  /** Confirma la identidad para una acción crítica: devuelve un token marcado por unos minutos. */
  reauthenticate(password: string, code: string | null): Observable<ReauthenticatedToken> {
    return this.http.post<ReauthenticatedToken>(API.securityRole.reauthenticate, { password, code });
  }
}
