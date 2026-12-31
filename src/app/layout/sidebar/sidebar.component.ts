import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { MENU } from '../../core/config/menu.config';
import { MenuItem } from '../../core/models/ui/menu.model';
import { LayoutService } from '../../core/services/ui/layout.service';
import { PageService } from '../../core/services/ui/page.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { PlanCapacitiesService } from '../../core/services/subscription/plan-capacities.service';
import { PlatformAccessService } from '../../core/services/platform/platform-access.service';
import { pathUntil, filterMenu, allowedMenu, menuPaths } from '../../core/utils/menu.utils';
import { BrandComponent } from '../../shared/components/brand/brand.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

import { TxPipe } from '../../core/i18n/tx.pipe';
/**
 * Sidebar: brand, buscador y menú de hasta 3 niveles (como peajes).
 * - Al navegar se abren las secciones y grupos que contienen la pantalla actual.
 * - Buscador: filtra sin distinguir tildes ni mayúsculas, abre las ramas que coinciden;
 *   Enter abre la primera pantalla encontrada, Escape limpia, Ctrl + K enfoca desde cualquier lugar.
 * - En tablet y celular es un panel: se cierra al elegir una pantalla o con Escape.
 * Estilos: styles.css, secciones 4.2, 4.5 y 4.6.
 */
@Component({
  selector: 'app-sidebar',
  imports: [TxPipe, RouterLink, RouterLinkActive, NgTemplateOutlet, IconComponent, BrandComponent],
  templateUrl: './sidebar.component.html',
  host: {
    class: 'app-sidebar',
    '[attr.aria-hidden]': 'layout.isMobile() && !layout.isPanelOpen() ? "true" : null',
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  protected readonly layout = inject(LayoutService);
  private readonly page = inject(PageService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly planCapacities = inject(PlanCapacitiesService);
  private readonly platform = inject(PlatformAccessService);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly filter = signal('');
  protected readonly filtering = computed(() => this.filter().trim().length > 0);
  /** Menú según los permisos del usuario en la empresa activa. */
  private readonly allowed = computed(() => {
    const permissions = this.auth.permissions();
    // Los permisos de plataforma no dependen de la empresa: se consultan aparte.
    const platform = this.platform.permissions();
    const company = this.auth.company();
    return allowedMenu(MENU, (p) => permissions.has(p) || platform.has(p), {
      allowsApi: this.planCapacities.allowsApi(),
      isOwner: !!company?.isOwner,
      completeSettings: !!company?.completeSettings,
    });
  });
  protected readonly menu = computed<MenuItem[]>(() =>
    filterMenu(this.allowed(), this.filter()),
  );
  private readonly visiblePaths = computed(() => menuPaths(this.menu()));

  /** Ids de las secciones y grupos abiertos por el usuario. */
  private readonly open = signal<ReadonlySet<string>>(new Set());
  /** Ids de las opciones que contienen la pantalla actual. */
  private readonly activeAncestors = computed(
    () =>
      new Set(
        pathUntil(MENU, this.page.url$())
          .slice(0, -1)
          .map((i) => i.id),
      ),
  );

  constructor() {
    // Al navegar: abrir el camino a la pantalla actual y cerrar el panel en móvil.
    effect(() => {
      const ancestors = this.activeAncestors();
      this.open.update((current) => new Set([...current, ...ancestors]));
    });
  }

  protected isOpen(item: MenuItem): boolean {
    return this.filtering() || this.open().has(item.id);
  }

  protected containsActive(item: MenuItem): boolean {
    return this.activeAncestors().has(item.id);
  }

  protected toggle(item: MenuItem): void {
    this.open.update((current) => {
      const newItem = new Set(current);
      if (newItem.has(item.id)) {
        newItem.delete(item.id);
      } else {
        newItem.add(item.id);
      }
      return newItem;
    });
  }

  protected onChooseScreen(): void {
    this.filter.set('');
    this.layout.closePanel();
  }

  protected inputFilterOn(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  protected onFilterKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      const first = this.visiblePaths()[0];
      if (first) {
        event.preventDefault();
        void this.router.navigateByUrl(first);
        this.onChooseScreen();
        this.searchInput()?.nativeElement.blur();
      }
    } else if (event.key === 'Escape') {
      this.filter.set('');
    }
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.layout.isMobile()) {
        this.layout.openPanel();
      }
      setTimeout(() => this.searchInput()?.nativeElement.focus());
    } else if (event.key === 'Escape' && this.layout.isPanelOpen()) {
      this.layout.closePanel();
    }
  }
}
