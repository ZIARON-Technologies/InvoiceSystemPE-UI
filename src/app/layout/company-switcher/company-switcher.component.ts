import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, catchError, of, switchMap, tap, timer } from 'rxjs';

import { Empresa, ResultadoEmpresas } from '../../core/models/sesion.model';
import { EmpresasApi } from '../../core/services/api/empresas.api';
import { AuthService } from '../../core/services/auth/auth.service';
import { SessionService } from '../../core/services/ui/session.service';
import { ToastService } from '../../core/services/ui/toast.service';
import { mensajeDeError } from '../../core/utils/errores-api';
import { iniciales, resaltar } from '../../core/utils/texto';
import { IconComponent } from '../../shared/components/icon/icon.component';

/** Empresas que se muestran sin escribir (las usadas más recientemente). */
const TOP_RECIENTES = 5;
/** Máximo de resultados al buscar; si hay más, se pide afinar la búsqueda. */
const TOP_RESULTADOS = 10;
/** Espera tras la última tecla antes de consultar, para no llamar a la API en cada letra. */
const ESPERA_MS = 220;

/**
 * Selector de empresa del header. Un usuario (sobre todo un contador) puede trabajar con muchas
 * empresas, así que no es una lista fija sino un buscador:
 * - Al abrir muestra las 5 usadas más recientemente.
 * - Al escribir busca por RUC o razón social (sin tildes ni mayúsculas) y muestra hasta 10.
 * - Teclado: ↑ ↓ para moverse, Enter para elegir, Escape para cerrar.
 * - En celular se abre a pantalla completa.
 * Estilos: styles.css, sección 4.4.
 */
@Component({
  selector: 'app-company-switcher',
  imports: [RouterLink, IconComponent],
  templateUrl: './company-switcher.component.html',
  host: {
    class: 'app-company-wrap',
    '(document:click)': 'onDocumentClick($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanySwitcherComponent {
  protected readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(EmpresasApi);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly boton = viewChild<ElementRef<HTMLButtonElement>>('boton');
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly abierto = signal(false);
  protected readonly consulta = signal('');
  protected readonly buscando = signal(false);
  protected readonly cambiando = signal(false);
  protected readonly resultado = signal<ResultadoEmpresas>({ items: [], total: 0 });
  /** Posición de la opción señalada con el teclado o el mouse. */
  protected readonly senalada = signal(0);

  protected readonly hayConsulta = computed(() => this.consulta().trim().length > 0);
  /** Hay más coincidencias de las que se muestran. */
  protected readonly hayMas = computed(
    () => this.resultado().total > this.resultado().items.length,
  );

  private readonly busqueda$ = new Subject<string>();

  constructor() {
    this.busqueda$
      .pipe(
        tap(() => this.buscando.set(true)),
        switchMap((texto) => {
          const hayTexto = texto.trim().length > 0;
          return timer(hayTexto ? ESPERA_MS : 0).pipe(
            switchMap(() =>
              this.api.buscar(texto, hayTexto ? TOP_RESULTADOS : TOP_RECIENTES).pipe(
                catchError(() => {
                  this.toast.mostrar('No se pudo buscar empresas. Intenta de nuevo.', 'err');
                  return of<ResultadoEmpresas>({ items: [], total: 0 });
                }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((resultado) => {
        this.resultado.set(resultado);
        this.senalada.set(0);
        this.buscando.set(false);
      });
  }

  protected readonly iniciales = iniciales;
  protected readonly resaltar = resaltar;

  protected alternar(): void {
    if (this.abierto()) {
      this.cerrar();
    } else {
      this.abrir();
    }
  }

  private abrir(): void {
    this.abierto.set(true);
    this.consulta.set('');
    this.busqueda$.next('');
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  protected cerrar(devolverFoco = true): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    if (devolverFoco) {
      this.boton()?.nativeElement.focus();
    }
  }

  protected onInput(event: Event): void {
    const texto = (event.target as HTMLInputElement).value;
    this.consulta.set(texto);
    this.busqueda$.next(texto);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const total = this.resultado().items.length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.senalada.update((i) => (total ? (i + 1) % total : 0));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.senalada.update((i) => (total ? (i - 1 + total) % total : 0));
        break;
      case 'Enter': {
        event.preventDefault();
        const empresa = this.resultado().items[this.senalada()];
        if (empresa) {
          this.elegir(empresa);
        }
        break;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.cerrar();
        break;
    }
  }

  protected elegir(empresa: Empresa): void {
    if (empresa.idPublico === this.session.empresaActiva()?.idPublico) {
      this.cerrar();
      return;
    }
    if (this.cambiando()) {
      return;
    }
    this.cambiando.set(true);
    this.auth.cambiarEmpresa(empresa.idPublico).subscribe({
      next: () => {
        this.cambiando.set(false);
        this.cerrar();
        this.toast.mostrar(`Ahora trabajas con ${empresa.razonSocial}`, 'ok');
      },
      error: (error: unknown) => {
        this.cambiando.set(false);
        this.toast.mostrar(
          mensajeDeError(error, 'No se pudo cambiar de empresa. Intenta de nuevo.'),
          'err',
        );
      },
    });
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.abierto() && !this.host.nativeElement.contains(event.target as Node)) {
      this.cerrar(false);
    }
  }
}
