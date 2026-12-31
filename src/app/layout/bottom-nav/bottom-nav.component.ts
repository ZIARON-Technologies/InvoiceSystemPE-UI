import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { PERMISSIONS } from '../../core/models/permissions';
import { AuthService } from '../../core/services/auth/auth.service';
import { LayoutService } from '../../core/services/ui/layout.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

import { TxPipe } from '../../core/i18n/tx.pipe';
/**
 * Barra de navegación inferior: solo en celular (< 768 px), con el botón Emitir al centro.
 * "Menú" abre el panel con el menú completo. Los accesos dependen de los permisos del perfil. Estilos: styles.css, sección 4.9.
 */
@Component({
  selector: 'app-bottom-nav',
  imports: [TxPipe, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <nav class="app-bottom-nav" [attr.aria-label]="'layout.quickAccess' | tx">
      <a routerLink="/start" routerLinkActive="is-active"
        ><app-icon name="house" [size]="21" />{{ 'layout.start' | tx }}</a
      >
      @if (can(permissions.viewDocuments)) {
        <a routerLink="/sales/documents/receipts" routerLinkActive="is-active"
          ><app-icon name="files" [size]="21" />{{ 'layout.docs' | tx }}</a
        >
      } @else {
        <span></span>
      }
      @if (can(permissions.documentsIssue)) {
        <a routerLink="/sales/issue" routerLinkActive="is-active">
          <span class="app-bottom-nav-fab"><app-icon name="plus" [size]="23" /></span>{{ 'layout.issue' | tx }}
        </a>
      } @else {
        <span></span>
      }
      @if (can(permissions.viewCustomers)) {
        <a routerLink="/catalogs/customers" routerLinkActive="is-active"
          ><app-icon name="users" [size]="21" />{{ 'layout.customers' | tx }}</a
        >
      } @else {
        <span></span>
      }
      <button type="button" aria-controls="main-menu" (click)="layout.openPanel()">
        <app-icon name="menu" [size]="21" />{{ 'layout.menu' | tx }}
      </button>
    </nav>
  `,
  host: { class: 'contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomNavComponent {
  protected readonly layout = inject(LayoutService);
  private readonly auth = inject(AuthService);
  protected readonly permissions = PERMISSIONS;

  /** Cada acceso solo aparece con su permiso (el espacio se conserva para que no se muevan). */
  protected can(permission: string): boolean {
    return this.auth.hasPermission(permission);
  }
}
