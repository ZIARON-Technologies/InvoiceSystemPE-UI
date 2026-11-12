import { Injectable, signal } from '@angular/core';

import { CELULAR_QUERY, SIDEBAR_MOVIL_QUERY, consultaMedia } from '../../utils/layout';
import { guardarPreferencia, leerPreferencia } from './storage';

const CLAVE_CONTRAIDO = 'isp-sidebar-contraido';

/**
 * Estado del layout: sidebar contraído (escritorio) o abierto como panel (tablet y celular).
 * Equivale al "pushmenu" de AdminLTE en peajes, sin JavaScript externo.
 */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly movilQuery = consultaMedia(SIDEBAR_MOVIL_QUERY);
  private readonly celularQuery = consultaMedia(CELULAR_QUERY);

  /** Pantalla menor a 992 px: el sidebar es un panel que se abre sobre el contenido. */
  readonly esMovil = signal(this.movilQuery.matches);
  /** Pantalla menor a 768 px: se muestra la barra de navegación inferior. */
  readonly esCelular = signal(this.celularQuery.matches);
  /** Escritorio: sidebar reducido a iconos (se expande al pasar el mouse). Se recuerda. */
  readonly contraido = signal(leerPreferencia(CLAVE_CONTRAIDO) === '1');
  /** Tablet y celular: panel del menú abierto. */
  readonly panelAbierto = signal(false);

  constructor() {
    this.movilQuery.addEventListener('change', (e) => {
      this.esMovil.set(e.matches);
      this.panelAbierto.set(false);
    });
    this.celularQuery.addEventListener('change', (e) => this.esCelular.set(e.matches));
  }

  /** Botón ☰ del header: en escritorio contrae o expande; en móvil abre o cierra el panel. */
  alternarSidebar(): void {
    if (this.esMovil()) {
      this.panelAbierto.update((v) => !v);
      return;
    }
    this.contraido.update((v) => !v);
    guardarPreferencia(CLAVE_CONTRAIDO, this.contraido() ? '1' : '0');
  }

  abrirPanel(): void {
    this.panelAbierto.set(true);
  }

  cerrarPanel(): void {
    this.panelAbierto.set(false);
  }
}
