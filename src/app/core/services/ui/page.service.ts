import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { APP_NAME } from '../../config/app.constants';
import { MENU } from '../../config/menu.config';
import { breadcrumbOf } from '../../utils/menu.utils';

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
  readonly breadcrumbs = computed(() => breadcrumbOf(MENU, this.url()));

  readonly pageTitle = computed(() => {
    const crumbs = this.breadcrumbs();
    if (crumbs.length > 0) {
      return crumbs[crumbs.length - 1].label;
    }
    let path = this.router.routerState.snapshot.root;
    while (path.firstChild) {
      path = path.firstChild;
    }
    return (path.data['title'] as string | undefined) ?? APP_NAME;
  });

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      const title = this.pageTitle();
      this.title.setTitle(title === APP_NAME ? APP_NAME : `${title} · ${APP_NAME}`);
    });
  }
}
