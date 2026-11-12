import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { APP_NOMBRE } from '../../config/app.constants';
import { MENU } from '../../config/menu.config';
import { breadcrumbDe } from '../../utils/menu.utils';

/**
 * Título de la página y breadcrumb a partir de la URL y del menú (`MENU`), para que los textos
 * estén en un solo lugar. Las rutas que no están en el menú pueden dar su título con `data.title`.
 */
@Injectable({ providedIn: 'root' })
export class PageService {
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
    ),
    { initialValue: this.router.url.split(/[?#]/)[0] },
  );

  readonly url$ = this.url;
  readonly breadcrumbs = computed(() => breadcrumbDe(MENU, this.url()));

  readonly pageTitle = computed(() => {
    const crumbs = this.breadcrumbs();
    if (crumbs.length > 0) {
      return crumbs[crumbs.length - 1].label;
    }
    let ruta = this.router.routerState.snapshot.root;
    while (ruta.firstChild) {
      ruta = ruta.firstChild;
    }
    return (ruta.data['title'] as string | undefined) ?? APP_NOMBRE;
  });

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      const titulo = this.pageTitle();
      this.title.setTitle(titulo === APP_NOMBRE ? APP_NOMBRE : `${titulo} · ${APP_NOMBRE}`);
    });
  }
}
