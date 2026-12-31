import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';

import { PERMISSIONS } from '../../core/models/permissions';
import { AuthService, PATH_CHOOSE_COMPANY } from '../../core/services/auth/auth.service';
import { LayoutService } from '../../core/services/ui/layout.service';
import { SessionService } from '../../core/services/ui/session.service';
import { ThemeMode, ThemeService } from '../../core/services/ui/theme.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { IconName } from '../../shared/components/icon/icons';

import { TxPipe } from '../../core/i18n/tx.pipe';
import { tx } from '../../core/i18n/tx';
type Dropdown = 'tema' | 'user';

/**
 * Header: botón del menú y empresa activa a la izquierda; Emitir, tema, pantalla completa y
 * usuario a la derecha. Los desplegables se cierran al hacer clic fuera o con Escape.
 * Estilos: styles.css, sección 4.3.
 */
@Component({
  selector: 'app-header',
  imports: [TxPipe, RouterLink, IconComponent],
  templateUrl: './header.component.html',
  host: {
    class: 'app-header',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'isOpen.set(null)',
    '(document:fullscreenchange)': 'completeScreen.set(!!document.fullscreenElement)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  protected readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  /** El botón Emitir solo se muestra con el permiso de emitir. */
  protected readonly canIssue = computed(() =>
    this.auth.hasPermission(PERMISSIONS.documentsIssue),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly isOpen = signal<Dropdown | null>(null);
  protected readonly completeScreen = signal(false);

  protected readonly modes: { value: ThemeMode; text: string; icon: IconName }[] = [
    { value: 'light', text: tx('layout.light'), icon: 'sun' },
    { value: 'dark', text: tx('layout.dark'), icon: 'moon' },
    { value: 'auto', text: tx('layout.automaticSystem'), icon: 'monitor' },
  ];

  protected toggle(which: Dropdown, event: MouseEvent): void {
    event.stopPropagation();
    this.isOpen.update((current) => (current === which ? null : which));
  }

  /** Abre "Elige tu empresa" (pantalla completa); al elegir o volver, regresa a la pantalla actual. */
  protected changeCompany(): void {
    this.isOpen.set(null);
    this.auth.rememberDestination(this.router.url);
    void this.router.navigateByUrl(PATH_CHOOSE_COMPANY);
  }

  protected signOut(): void {
    this.isOpen.set(null);
    this.auth.signOut();
  }

  protected chooseTheme(mode: ThemeMode): void {
    this.theme.change(mode);
    this.isOpen.set(null);
  }

  protected toggleCompleteScreen(): void {
    if (this.document.fullscreenElement) {
      void this.document.exitFullscreen();
    } else {
      void this.document.documentElement.requestFullscreen?.();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    const inside = (event.target as HTMLElement | null)?.closest('[data-desplegable]');
    if (!inside || !this.host.nativeElement.contains(inside)) {
      this.isOpen.set(null);
    }
  }
}
