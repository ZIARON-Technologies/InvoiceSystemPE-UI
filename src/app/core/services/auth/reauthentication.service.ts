import { Injectable, signal } from '@angular/core';
import { Observable, ReplaySubject, take } from 'rxjs';

/** Lo que pide la ventana de reautenticación. */
export interface ReauthenticationOrder {
  /** La cuenta tiene verificación en dos pasos: además de la contraseña, el código. */
  requiresCode: boolean;
}

/**
 * Reautenticación para acciones críticas (dar o quitar accesos, perfiles, API keys, credenciales SUNAT). Cuando la
 * API responde 403 `reautenticacion-requerida`, `authInterceptor` llama a `solicitar()`: se abre la ventana global
 * (`<app-reautenticacion>`, en `App`), la persona confirma su contraseña (y su código) y la llamada se repite sola.
 * Si varias llamadas lo piden a la vez, se pregunta una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class ReauthenticationService {
  private readonly currentOrder = signal<ReauthenticationOrder | null>(null);
  /** Pedido en curso (null si la ventana está cerrada). */
  readonly order = this.currentOrder.asReadonly();

  private response: ReplaySubject<boolean> | null = null;

  /** Abre la ventana (o se une a la que ya está abierta). Emite `true` si se confirmó la identidad. */
  request(requiresCode: boolean): Observable<boolean> {
    if (!this.response) {
      this.response = new ReplaySubject<boolean>(1);
      this.currentOrder.set({ requiresCode });
    } else if (requiresCode && !this.currentOrder()?.requiresCode) {
      this.currentOrder.set({ requiresCode });
    }
    return this.response.pipe(take(1));
  }

  /** Cierra la ventana: `true` si ya se reemplazó el token, `false` si se canceló. */
  finish(confirmed: boolean): void {
    const response = this.response;
    this.response = null;
    this.currentOrder.set(null);
    response?.next(confirmed);
    response?.complete();
  }
}
