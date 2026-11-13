import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subject, catchError, of, switchMap, tap, timer } from 'rxjs';

import { RUTA_REGISTRAR_EMPRESA } from '../../../../core/guards/auth.guard';
import { Empresa, ResultadoEmpresas } from '../../../../core/models/sesion.model';
import { EmpresasApi } from '../../../../core/services/api/empresas.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { iniciales, resaltar } from '../../../../core/utils/texto';
import { FooterComponent } from '../../../../layout/footer/footer.component';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/** Empresas por página. */
const POR_PAGINA = 10;
/** Espera tras la última tecla antes de consultar, para no llamar a la API en cada letra. */
const ESPERA_MS = 220;

/** Lo que se pide a la API: texto del buscador y página. */
interface Consulta {
  texto: string;
  pagina: number;
  /** Esperar antes de consultar (solo al escribir). */
  esperar: boolean;
}

/**
 * "¿Con qué empresa vas a trabajar?" (/elegir-empresa), a pantalla completa y sin menú, como una pantalla de
 * bloqueo: no se ve nada de ninguna empresa hasta elegir una. Se abre:
 * - Al iniciar sesión, si el usuario tiene varias empresas (con una sola entra directo).
 * - Desde "Cambiar de empresa", en el menú del usuario. Ahí se puede volver sin cambiar (Escape).
 *
 * Pensada también para estudios contables con 50 o 100 empresas:
 * - Tabla de 10 empresas por página (las usadas más recientemente primero) con paginado.
 * - Buscador que filtra la tabla mientras se escribe, por RUC o razón social: la propia tabla hace de
 *   autocompletado (sin una lista desplegable encima de otra lista).
 * - Elegir es en dos pasos, para que un clic accidental no cambie de empresa: un clic (o las flechas) solo
 *   SELECCIONA la fila; se entra con "Continuar". Atajos: doble clic en la fila o Enter.
 * La empresa actual viene seleccionada; si no hay, la primera de la lista.
 * No hay paso de "elegir perfil": cada usuario tiene un solo perfil por empresa, que se ve en su fila.
 * Estilos: styles.css, sección 4.4.
 */
@Component({
  selector: 'app-elegir-empresa',
  imports: [RouterLink, BrandComponent, IconComponent, FooterComponent],
  templateUrl: './elegir-empresa.component.html',
  host: { class: 'app-elegir', '(document:keydown.escape)': 'volver()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ElegirEmpresaComponent {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(EmpresasApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly rutaRegistrar = RUTA_REGISTRAR_EMPRESA;
  /** Empresa con la que ya trabajaba (si llegó desde "Cambiar de empresa"); se puede volver a ella. */
  protected readonly actual = this.auth.empresa;
  protected readonly texto = signal('');
  protected readonly pagina = signal(1);
  protected readonly buscando = signal(true);
  /** Se está abriendo la empresa (deshabilita todo y muestra "Abriendo…"). */
  protected readonly entrando = signal(false);
  protected readonly resultado = signal<ResultadoEmpresas>({ items: [], total: 0 });
  /** Fila seleccionada de la página (con clic o flechas); -1 si no hay ninguna. */
  protected readonly seleccionada = signal(-1);

  protected readonly empresaSeleccionada = computed<Empresa | null>(
    () => this.resultado().items[this.seleccionada()] ?? null,
  );
  protected readonly hayTexto = computed(() => this.texto().trim().length > 0);
  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.resultado().total / POR_PAGINA)),
  );
  /** "1–10 de 53". */
  protected readonly rango = computed(() => {
    const { items, total } = this.resultado();
    if (!total) {
      return '';
    }
    const desde = (this.pagina() - 1) * POR_PAGINA + 1;
    return `${desde}–${desde + items.length - 1} de ${total}`;
  });

  protected readonly iniciales = iniciales;
  protected readonly resaltar = resaltar;

  private readonly consulta$ = new Subject<Consulta>();

  constructor() {
    this.consulta$
      .pipe(
        tap(() => this.buscando.set(true)),
        switchMap(({ texto, pagina, esperar }) =>
          timer(esperar ? ESPERA_MS : 0).pipe(
            switchMap(() =>
              this.api.buscar(texto, POR_PAGINA, pagina).pipe(
                catchError((error: unknown) => {
                  this.toast.mostrar(
                    mensajeDeError(error, 'No pudimos cargar tus empresas. Intenta de nuevo.'),
                    'err',
                  );
                  return of<ResultadoEmpresas>({ items: [], total: 0 });
                }),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((resultado) => {
        this.resultado.set(resultado);
        // Queda seleccionada la actual (si está en la página); si no, la primera.
        const actual = resultado.items.findIndex((e) => e.idPublico === this.actual()?.idPublico);
        this.seleccionada.set(resultado.items.length ? Math.max(actual, 0) : -1);
        this.buscando.set(false);
      });
    this.consultar(false);
    afterNextRender(() => this.campo()?.nativeElement.focus());
  }

  /** Filtra mientras se escribe (vuelve a la página 1). */
  protected onInput(event: Event): void {
    this.texto.set((event.target as HTMLInputElement).value);
    this.pagina.set(1);
    this.consultar(true);
  }

  protected limpiar(): void {
    this.texto.set('');
    this.pagina.set(1);
    this.consultar(false);
    this.campo()?.nativeElement.focus();
  }

  protected irA(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas() || pagina === this.pagina()) {
      return;
    }
    this.pagina.set(pagina);
    this.consultar(false);
  }

  /**
   * Teclado (en el buscador o en una fila): ↓ ↑ cambian la fila seleccionada, Re Pág / Av Pág cambian de
   * página y Enter continúa con la seleccionada. ← → se dejan al buscador para mover el cursor.
   */
  protected onKeydown(event: KeyboardEvent): void {
    const total = this.resultado().items.length;
    const objetivo = event.target as HTMLElement;
    const enBuscador = objetivo === this.campo()?.nativeElement;
    const enFila = objetivo.classList.contains('app-elegir-fila');
    if (!total || (!enBuscador && !enFila)) {
      return;
    }
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        this.continuar();
        return;
      case 'PageDown':
      case 'PageUp':
        event.preventDefault();
        this.irA(this.pagina() + (event.key === 'PageDown' ? 1 : -1));
        return;
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const paso = event.key === 'ArrowDown' ? 1 : -1;
        this.seleccionada.update((i) => (i + paso + total) % total);
        if (enFila) {
          setTimeout(() => document.getElementById(`empresa-${this.seleccionada()}`)?.focus());
        }
      }
    }
  }

  /** Doble clic: selecciona y continúa. */
  protected entrarDirecto(indice: number): void {
    this.seleccionada.set(indice);
    this.continuar();
  }

  /** Entra con la empresa seleccionada (si es la actual, solo vuelve). */
  protected continuar(): void {
    const empresa = this.empresaSeleccionada();
    if (!empresa || this.entrando()) {
      return;
    }
    if (empresa.idPublico === this.actual()?.idPublico) {
      this.volver();
      return;
    }
    this.entrando.set(true);
    this.auth.cambiarEmpresa(empresa.idPublico).subscribe({
      next: () => {
        this.toast.mostrar(`Ahora trabajas con ${empresa.razonSocial}`, 'ok');
        void this.router.navigateByUrl(this.auth.tomarDestino());
      },
      error: (error: unknown) => {
        this.entrando.set(false);
        this.toast.mostrar(
          mensajeDeError(error, 'No pudimos abrir esa empresa. Intenta de nuevo.'),
          'err',
        );
      },
    });
  }

  /** Vuelve a la pantalla anterior sin cambiar de empresa (solo si ya trabajaba con una). */
  protected volver(): void {
    if (this.actual() && !this.entrando()) {
      void this.router.navigateByUrl(this.auth.tomarDestino());
    }
  }

  protected cerrarSesion(): void {
    this.auth.cerrarSesion();
  }

  private consultar(esperar: boolean): void {
    this.consulta$.next({ texto: this.texto(), pagina: this.pagina(), esperar });
  }
}
