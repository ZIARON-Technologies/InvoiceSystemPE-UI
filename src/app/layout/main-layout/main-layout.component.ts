import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { MENU } from '../../core/config/menu.config';
import { AuthService, RUTAS_AUTH } from '../../core/services/auth/auth.service';
import { LayoutService } from '../../core/services/ui/layout.service';
import { PageService } from '../../core/services/ui/page.service';
import { ToastService } from '../../core/services/ui/toast.service';
import { caminoHasta } from '../../core/utils/menu.utils';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';
import { FooterComponent } from '../footer/footer.component';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

/**
 * Layout de las pantallas con sesión: brand + sidebar, header, contenido (título y breadcrumb)
 * y footer. Misma estructura que peajes. Los estilos están en styles.css, sección 4.
 *
 * Al cambiar de empresa, la pantalla abierta se vuelve a crear (y vuelve a pedir sus datos a la API) sin
 * recargar el navegador: el `<router-outlet>` está dentro de un `@for` cuya clave es la empresa activa. Así
 * ninguna pantalla tiene que escuchar el cambio por su cuenta, y solo se recarga la que se está viendo. Si en la
 * empresa nueva el perfil no tiene permiso para esa pantalla, se vuelve al inicio.
 */
@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    HeaderComponent,
    SidebarComponent,
    FooterComponent,
    BottomNavComponent,
    IconComponent,
    DatePipe,
  ],
  templateUrl: './main-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  protected readonly layout = inject(LayoutService);
  protected readonly page = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Demo sin registro: cuándo vence (se muestra un aviso arriba del contenido). */
  protected readonly demoExpira = this.auth.demoExpira;
  protected readonly rutaRegistro = RUTAS_AUTH.registro;

  /** Clave del contenido: cambia con la empresa activa y obliga a recrear la pantalla. */
  protected readonly claveEmpresa = computed(() => this.auth.empresa()?.idPublico ?? 'sin-empresa');

  constructor() {
    let anterior: string | null = null;
    effect(() => {
      const actual = this.claveEmpresa();
      if (anterior !== null && anterior !== actual) {
        untracked(() => this.revisarPermiso());
      }
      anterior = actual;
    });
  }

  /** Si la pantalla abierta exige un permiso que el perfil no tiene en la empresa nueva, vuelve al inicio. */
  private revisarPermiso(): void {
    const url = this.router.url.split(/[?#]/)[0];
    const sinPermiso = caminoHasta(MENU, url).some(
      (opcion) => opcion.permiso && !this.auth.tienePermiso(opcion.permiso),
    );
    if (sinPermiso) {
      this.toast.mostrar(
        'En esta empresa tu perfil no tiene acceso a esa opción. Te llevamos al inicio.',
        'info',
      );
      void this.router.navigateByUrl('/inicio');
    }
  }

  /** Para crear una cuenta propia se sale de la demo (el registro es sin sesión). */
  protected salirDeDemo(event: Event): void {
    event.preventDefault();
    this.auth.cerrarSesion();
    void this.router.navigateByUrl(RUTAS_AUTH.registro);
  }
}
