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

import { PATH_REGISTER_COMPANY } from '../../../../core/guards/auth.guard';
import { Company, CompanyResult } from '../../../../core/models/session.model';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ThemeService } from '../../../../core/services/ui/theme.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { initial, highlight } from '../../../../core/utils/text';
import { FooterComponent } from '../../../../layout/footer/footer.component';
import { BrandComponent } from '../../../../shared/components/brand/brand.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/** Empresas por página. */
const BY_PAGE = 10;
/** Espera tras la última tecla antes de consultar, para no llamar a la API en cada letra. */
const MS_WAIT = 220;

/** Lo que se pide a la API: texto del buscador y página. */
interface Query {
  text: string;
  page: number;
  /** Esperar antes de consultar (solo al escribir). */
  wait: boolean;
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
  selector: 'app-choose-company',
  imports: [TxPipe, RouterLink, BrandComponent, IconComponent, FooterComponent],
  templateUrl: './choose-company.component.html',
  host: { class: 'app-choose', '(document:keydown.escape)': 'goBack()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChooseCompanyComponent {
  protected readonly session = inject(SessionService);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(CompaniesApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly registerPath = PATH_REGISTER_COMPANY;
  /** Empresa con la que ya trabajaba (si llegó desde "Cambiar de empresa"); se puede volver a ella. */
  protected readonly current = this.auth.company;
  protected readonly text = signal('');
  protected readonly page = signal(1);
  protected readonly searching = signal(true);
  /** Se está abriendo la empresa (deshabilita todo y muestra "Abriendo…"). */
  protected readonly signingIn = signal(false);
  protected readonly result = signal<CompanyResult>({ items: [], total: 0 });
  /** Fila seleccionada de la página (con clic o flechas); -1 si no hay ninguna. */
  protected readonly selected = signal(-1);

  protected readonly selectedCompany = computed<Company | null>(
    () => this.result().items[this.selected()] ?? null,
  );
  protected readonly textHas = computed(() => this.text().trim().length > 0);
  protected readonly pagesTotal = computed(() =>
    Math.max(1, Math.ceil(this.result().total / BY_PAGE)),
  );
  /** "1–10 de 53". */
  protected readonly range = computed(() => {
    const { items, total } = this.result();
    if (!total) {
      return '';
    }
    const from = (this.page() - 1) * BY_PAGE + 1;
    return tx('common.of', { from: from, items: from + items.length - 1, total: total });
  });

  protected readonly initial = initial;
  protected readonly highlight = highlight;

  private readonly query$ = new Subject<Query>();

  constructor() {
    this.query$
      .pipe(
        tap(() => this.searching.set(true)),
        switchMap(({ text, page, wait }) =>
          timer(wait ? MS_WAIT : 0).pipe(
            switchMap(() =>
              this.api.search(text, BY_PAGE, page).pipe(
                catchError((error: unknown) => {
                  this.toast.show(
                    errorMessage(error, tx('companies.weCouldNotLoadCompanies')),
                    'err',
                  );
                  return of<CompanyResult>({ items: [], total: 0 });
                }),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((result) => {
        this.result.set(result);
        // Queda seleccionada la actual (si está en la página); si no, la primera.
        const current = result.items.findIndex((e) => e.publicId === this.current()?.publicId);
        this.selected.set(result.items.length ? Math.max(current, 0) : -1);
        this.searching.set(false);
      });
    this.query(false);
    afterNextRender(() => this.field()?.nativeElement.focus());
  }

  /** Filtra mientras se escribe (vuelve a la página 1). */
  protected onInput(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
    this.page.set(1);
    this.query(true);
  }

  protected clear(): void {
    this.text.set('');
    this.page.set(1);
    this.query(false);
    this.field()?.nativeElement.focus();
  }

  protected irA(page: number): void {
    if (page < 1 || page > this.pagesTotal() || page === this.page()) {
      return;
    }
    this.page.set(page);
    this.query(false);
  }

  /**
   * Teclado (en el buscador o en una fila): ↓ ↑ cambian la fila seleccionada, Re Pág / Av Pág cambian de
   * página y Enter continúa con la seleccionada. ← → se dejan al buscador para mover el cursor.
   */
  protected onKeydown(event: KeyboardEvent): void {
    const total = this.result().items.length;
    const target = event.target as HTMLElement;
    const inSearchBox = target === this.field()?.nativeElement;
    const inRow = target.classList.contains('app-choose-row');
    if (!total || (!inSearchBox && !inRow)) {
      return;
    }
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        this.proceed();
        return;
      case 'PageDown':
      case 'PageUp':
        event.preventDefault();
        this.irA(this.page() + (event.key === 'PageDown' ? 1 : -1));
        return;
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.selected.update((i) => (i + step + total) % total);
        if (inRow) {
          setTimeout(() => document.getElementById(`empresa-${this.selected()}`)?.focus());
        }
      }
    }
  }

  /** Doble clic: selecciona y continúa. */
  protected enterDirect(index: number): void {
    this.selected.set(index);
    this.proceed();
  }

  /** Entra con la empresa seleccionada (si es la actual, solo vuelve). */
  protected proceed(): void {
    const company = this.selectedCompany();
    if (!company || this.signingIn()) {
      return;
    }
    if (company.publicId === this.current()?.publicId) {
      this.goBack();
      return;
    }
    this.signingIn.set(true);
    this.auth.changeCompany(company.publicId).subscribe({
      next: () => {
        this.toast.show(tx('companies.nowWork', { legalName: company.legalName }), 'ok');
        void this.router.navigateByUrl(this.auth.takeDestination());
      },
      error: (error: unknown) => {
        this.signingIn.set(false);
        this.toast.show(
          errorMessage(error, tx('companies.weCouldNotOpenCompany')),
          'err',
        );
      },
    });
  }

  /** Vuelve a la pantalla anterior sin cambiar de empresa (solo si ya trabajaba con una). */
  protected goBack(): void {
    if (this.current() && !this.signingIn()) {
      void this.router.navigateByUrl(this.auth.takeDestination());
    }
  }

  protected signOut(): void {
    this.auth.signOut();
  }

  private query(wait: boolean): void {
    this.query$.next({ text: this.text(), page: this.page(), wait });
  }
}
