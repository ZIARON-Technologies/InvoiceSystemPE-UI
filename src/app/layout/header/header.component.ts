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

import { PERMISOS } from '../../core/models/permisos';
import { AuthService, RUTA_ELEGIR_EMPRESA } from '../../core/services/auth/auth.service';
import { LayoutService } from '../../core/services/ui/layout.service';
import { SessionService } from '../../core/services/ui/session.service';
import { ModoTema, ThemeService } from '../../core/services/ui/theme.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { IconName } from '../../shared/components/icon/icons';

type Desplegable = 'tema' | 'usuario';

/**
 * Header: botón del menú y empresa activa a la izquierda; Emitir, tema, pantalla completa y
 * usuario a la derecha. Los desplegables se cierran al hacer clic fuera o con Escape.
 * Estilos: styles.css, sección 4.3.
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink, IconComponent],
  templateUrl: './header.component.html',
  host: {
    class: 'app-header',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'abierto.set(null)',
    '(document:fullscreenchange)': 'pantallaCompleta.set(!!document.fullscreenElement)',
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
  protected readonly puedeEmitir = computed(() =>
    this.auth.tienePermiso(PERMISOS.comprobantesEmitir),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly abierto = signal<Desplegable | null>(null);
  protected readonly pantallaCompleta = signal(false);

  protected readonly modos: { valor: ModoTema; texto: string; icono: IconName }[] = [
    { valor: 'claro', texto: 'Claro', icono: 'sun' },
    { valor: 'oscuro', texto: 'Oscuro', icono: 'moon' },
    { valor: 'auto', texto: 'Automático (sistema)', icono: 'monitor' },
  ];

  protected alternar(cual: Desplegable, event: MouseEvent): void {
    event.stopPropagation();
    this.abierto.update((actual) => (actual === cual ? null : cual));
  }

  /** Abre "Elige tu empresa" (pantalla completa); al elegir o volver, regresa a la pantalla actual. */
  protected cambiarEmpresa(): void {
    this.abierto.set(null);
    this.auth.recordarDestino(this.router.url);
    void this.router.navigateByUrl(RUTA_ELEGIR_EMPRESA);
  }

  protected cerrarSesion(): void {
    this.abierto.set(null);
    this.auth.cerrarSesion();
  }

  protected elegirTema(modo: ModoTema): void {
    this.theme.cambiar(modo);
    this.abierto.set(null);
  }

  protected alternarPantallaCompleta(): void {
    if (this.document.fullscreenElement) {
      void this.document.exitFullscreen();
    } else {
      void this.document.documentElement.requestFullscreen?.();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    const dentro = (event.target as HTMLElement | null)?.closest('[data-desplegable]');
    if (!dentro || !this.host.nativeElement.contains(dentro)) {
      this.abierto.set(null);
    }
  }
}
