import { Injectable, signal } from '@angular/core';

import { QUERY_MOBILE, QUERY_MOBILE_SIDEBAR, mediaQuery } from '../../utils/layout';
import { savePreference, readPreference } from './storage';

const COLLAPSED_PASSWORD = 'isp-sidebar-contraido';

/**
 * Estado del layout: sidebar contraído (escritorio) o abierto como panel (tablet y celular).
 * Equivale al "pushmenu" de AdminLTE en peajes, sin JavaScript externo.
 */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly queryMobile = mediaQuery(QUERY_MOBILE_SIDEBAR);
  private readonly phoneQuery = mediaQuery(QUERY_MOBILE);

  /** Pantalla menor a 992 px: el sidebar es un panel que se abre sobre el contenido. */
  readonly isMobile = signal(this.queryMobile.matches);
  /** Pantalla menor a 768 px: se muestra la barra de navegación inferior. */
  readonly isPhone = signal(this.phoneQuery.matches);
  /** Escritorio: sidebar reducido a iconos (se expande al pasar el mouse). Se recuerda. */
  readonly collapsed = signal(readPreference(COLLAPSED_PASSWORD) === '1');
  /** Tablet y celular: panel del menú abierto. */
  readonly isPanelOpen = signal(false);

  constructor() {
    this.queryMobile.addEventListener('change', (e) => {
      this.isMobile.set(e.matches);
      this.isPanelOpen.set(false);
    });
    this.phoneQuery.addEventListener('change', (e) => this.isPhone.set(e.matches));
  }

  /** Botón ☰ del header: en escritorio contrae o expande; en móvil abre o cierra el panel. */
  toggleSidebar(): void {
    if (this.isMobile()) {
      this.isPanelOpen.update((v) => !v);
      return;
    }
    this.collapsed.update((v) => !v);
    savePreference(COLLAPSED_PASSWORD, this.collapsed() ? '1' : '0');
  }

  openPanel(): void {
    this.isPanelOpen.set(true);
  }

  closePanel(): void {
    this.isPanelOpen.set(false);
  }
}
