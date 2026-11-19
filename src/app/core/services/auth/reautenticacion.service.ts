import { Injectable, signal } from '@angular/core';
import { Observable, ReplaySubject, take } from 'rxjs';

/** Lo que pide la ventana de reautenticación. */
export interface PedidoReautenticacion {
  /** La cuenta tiene verificación en dos pasos: además de la contraseña, el código. */
  requiereCodigo: boolean;
}

/**
 * Reautenticación para acciones críticas (dar o quitar accesos, perfiles, API keys, credenciales SUNAT). Cuando la
 * API responde 403 `reautenticacion-requerida`, `authInterceptor` llama a `solicitar()`: se abre la ventana global
 * (`<app-reautenticacion>`, en `App`), la persona confirma su contraseña (y su código) y la llamada se repite sola.
 * Si varias llamadas lo piden a la vez, se pregunta una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class ReautenticacionService {
  private readonly pedidoActual = signal<PedidoReautenticacion | null>(null);
  /** Pedido en curso (null si la ventana está cerrada). */
  readonly pedido = this.pedidoActual.asReadonly();

  private respuesta: ReplaySubject<boolean> | null = null;

  /** Abre la ventana (o se une a la que ya está abierta). Emite `true` si se confirmó la identidad. */
  solicitar(requiereCodigo: boolean): Observable<boolean> {
    if (!this.respuesta) {
      this.respuesta = new ReplaySubject<boolean>(1);
      this.pedidoActual.set({ requiereCodigo });
    } else if (requiereCodigo && !this.pedidoActual()?.requiereCodigo) {
      this.pedidoActual.set({ requiereCodigo });
    }
    return this.respuesta.pipe(take(1));
  }

  /** Cierra la ventana: `true` si ya se reemplazó el token, `false` si se canceló. */
  terminar(confirmado: boolean): void {
    const respuesta = this.respuesta;
    this.respuesta = null;
    this.pedidoActual.set(null);
    respuesta?.next(confirmado);
    respuesta?.complete();
  }
}
