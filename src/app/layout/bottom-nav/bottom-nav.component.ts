import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { PERMISOS } from '../../core/models/permisos';
import { AuthService } from '../../core/services/auth/auth.service';
import { LayoutService } from '../../core/services/ui/layout.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

/**
 * Barra de navegación inferior: solo en celular (< 768 px), con el botón Emitir al centro.
 * "Menú" abre el panel con el menú completo. Los accesos dependen de los permisos del perfil. Estilos: styles.css, sección 4.9.
 */
@Component({
  selector: 'app-bottom-nav',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  template: `
    <nav class="app-bottom-nav" aria-label="Accesos rápidos">
      <a routerLink="/inicio" routerLinkActive="is-active"
        ><app-icon name="house" [size]="21" />Inicio</a
      >
      @if (puede(permisos.comprobantesVer)) {
        <a routerLink="/ventas/comprobantes/boletas" routerLinkActive="is-active"
          ><app-icon name="files" [size]="21" />Comprob.</a
        >
      } @else {
        <span></span>
      }
      @if (puede(permisos.comprobantesEmitir)) {
        <a routerLink="/ventas/emitir" routerLinkActive="is-active">
          <span class="app-bottom-nav-fab"><app-icon name="plus" [size]="23" /></span>Emitir
        </a>
      } @else {
        <span></span>
      }
      @if (puede(permisos.clientesVer)) {
        <a routerLink="/catalogos/clientes" routerLinkActive="is-active"
          ><app-icon name="users" [size]="21" />Clientes</a
        >
      } @else {
        <span></span>
      }
      <button type="button" aria-controls="menu-principal" (click)="layout.abrirPanel()">
        <app-icon name="menu" [size]="21" />Menú
      </button>
    </nav>
  `,
  host: { class: 'contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomNavComponent {
  protected readonly layout = inject(LayoutService);
  private readonly auth = inject(AuthService);
  protected readonly permisos = PERMISOS;

  /** Cada acceso solo aparece con su permiso (el espacio se conserva para que no se muevan). */
  protected puede(permiso: string): boolean {
    return this.auth.tienePermiso(permiso);
  }
}
