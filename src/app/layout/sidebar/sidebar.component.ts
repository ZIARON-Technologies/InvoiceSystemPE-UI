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
import { CapacidadesPlanService } from '../../core/services/suscripcion/capacidades-plan.service';
import { AccesoPlataformaService } from '../../core/services/plataforma/acceso-plataforma.service';
import { caminoHasta, filtrarMenu, menuPermitido, rutasDelMenu } from '../../core/utils/menu.utils';
import { BrandComponent } from '../../shared/components/brand/brand.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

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
  imports: [RouterLink, RouterLinkActive, NgTemplateOutlet, IconComponent, BrandComponent],
  templateUrl: './sidebar.component.html',
  host: {
    class: 'app-sidebar',
    '[attr.aria-hidden]': 'layout.esMovil() && !layout.panelAbierto() ? "true" : null',
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  protected readonly layout = inject(LayoutService);
  private readonly page = inject(PageService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly capacidadesPlan = inject(CapacidadesPlanService);
  private readonly plataforma = inject(AccesoPlataformaService);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly filtro = signal('');
  protected readonly filtrando = computed(() => this.filtro().trim().length > 0);
  /** Menú según los permisos del usuario en la empresa activa. */
  private readonly permitido = computed(() => {
    const permisos = this.auth.permisos();
    // Los permisos de plataforma no dependen de la empresa: se consultan aparte.
    const plataforma = this.plataforma.permisos();
    const empresa = this.auth.empresa();
    return menuPermitido(MENU, (p) => permisos.has(p) || plataforma.has(p), {
      permiteApi: this.capacidadesPlan.permiteApi(),
      esPropietario: !!empresa?.esPropietario,
      configuracionCompleta: !!empresa?.configuracionCompleta,
    });
  });
  protected readonly menu = computed<MenuItem[]>(() =>
    filtrarMenu(this.permitido(), this.filtro()),
  );
  private readonly rutasVisibles = computed(() => rutasDelMenu(this.menu()));

  /** Ids de las secciones y grupos abiertos por el usuario. */
  private readonly abiertos = signal<ReadonlySet<string>>(new Set());
  /** Ids de las opciones que contienen la pantalla actual. */
  private readonly ancestrosActivos = computed(
    () =>
      new Set(
        caminoHasta(MENU, this.page.url$())
          .slice(0, -1)
          .map((i) => i.id),
      ),
  );

  constructor() {
    // Al navegar: abrir el camino a la pantalla actual y cerrar el panel en móvil.
    effect(() => {
      const ancestros = this.ancestrosActivos();
      this.abiertos.update((actual) => new Set([...actual, ...ancestros]));
    });
  }

  protected estaAbierto(item: MenuItem): boolean {
    return this.filtrando() || this.abiertos().has(item.id);
  }

  protected contieneActiva(item: MenuItem): boolean {
    return this.ancestrosActivos().has(item.id);
  }

  protected alternar(item: MenuItem): void {
    this.abiertos.update((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(item.id)) {
        nuevo.delete(item.id);
      } else {
        nuevo.add(item.id);
      }
      return nuevo;
    });
  }

  protected alElegirPantalla(): void {
    this.filtro.set('');
    this.layout.cerrarPanel();
  }

  protected onFiltroInput(event: Event): void {
    this.filtro.set((event.target as HTMLInputElement).value);
  }

  protected onFiltroKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      const primera = this.rutasVisibles()[0];
      if (primera) {
        event.preventDefault();
        void this.router.navigateByUrl(primera);
        this.alElegirPantalla();
        this.searchInput()?.nativeElement.blur();
      }
    } else if (event.key === 'Escape') {
      this.filtro.set('');
    }
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.layout.esMovil()) {
        this.layout.abrirPanel();
      }
      setTimeout(() => this.searchInput()?.nativeElement.focus());
    } else if (event.key === 'Escape' && this.layout.panelAbierto()) {
      this.layout.cerrarPanel();
    }
  }
}
