import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';

import { Ubigeo } from '../../../core/models/company.model';
import { CompaniesApi } from '../../../core/services/api/companies.api';
import { IconComponent } from '../icon/icon.component';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/** "MIRAFLORES · LIMA, LIMA" */
export function ubigeoText(u: Ubigeo): string {
  return `${u.district} · ${u.province}, ${u.department}`;
}

/**
 * Campo para elegir un distrito escribiendo su nombre ("mira…" → Miraflores, Lima). El valor del
 * formulario es el código de ubigeo (6 dígitos). Teclado: ↑ ↓ Enter Escape.
 *
 *   <app-ubigeo-select formControlName="ubigeo" [inicial]="empresa.ubigeo…" inputId="ubigeo" />
 */
@Component({
  selector: 'app-ubigeo-select',
  imports: [TxPipe, IconComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UbigeoSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="ui-input-wrap">
      <app-icon
        [name]="searching() ? 'loader-circle' : 'map-pin'"
        [size]="18"
        [class.ui-spin]="searching()"
      />
      <input
        class="ui-input"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        [placeholder]="'shared.typeDistrictExampleMiraflores' | tx"
        [id]="inputId()"
        [class.is-invalid]="invalid()"
        [attr.aria-invalid]="invalid()"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="inputId() + '-lista'"
        [disabled]="disabled()"
        [value]="text()"
        (input)="onWrite($event)"
        (keydown)="onType($event)"
        (blur)="onExit()"
      />
      @if (isOpen() && options().length > 0) {
        <ul
          class="ui-suggest ui-scroll"
          [class.ui-suggest-up]="opensUp()"
          role="listbox"
          [id]="inputId() + '-lista'"
        >
          @for (option of options(); track option.code; let i = $index) {
            <li
              role="option"
              [class.is-flagged]="i === flagged()"
              [attr.aria-selected]="i === flagged()"
              (mouseenter)="flagged.set(i)"
              (mousedown)="$event.preventDefault(); choose(option)"
            >
              <span class="font-semibold">{{ option.district }}</span>
              <small>{{ option.province }}, {{ option.department }} · {{ option.code }}</small>
            </li>
          }
        </ul>
      }
    </div>
  `,
  host: { class: 'relative block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UbigeoSelectComponent implements ControlValueAccessor {
  private readonly api = inject(CompaniesApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly inputId = input('ubigeo');
  /** Ubigeo ya guardado (al editar), para mostrar su nombre. */
  readonly initial = input<Ubigeo | null>(null);
  readonly invalid = input(false);

  protected readonly text = signal('');
  protected readonly options = signal<Ubigeo[]>([]);
  protected readonly isOpen = signal(false);
  protected readonly searching = signal(false);
  protected readonly flagged = signal(0);
  protected readonly disabled = signal(false);
  /** Abre sobre el campo cuando el pie de la ventana no deja espacio para las sugerencias. */
  protected readonly opensUp = signal(false);

  private code: string | null = null;
  private chosen: Ubigeo | null = null;
  private onChange: (value: string | null) => void = () => undefined;
  private onTouch: () => void = () => undefined;
  private readonly search$ = new Subject<string>();

  constructor() {
    // El nombre del ubigeo guardado puede llegar después del valor (al cargar una empresa).
    effect(() => {
      const initial = this.initial();
      if (initial && initial.code === this.code) {
        this.chosen = initial;
        this.text.set(ubigeoText(initial));
      }
    });

    this.search$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((text) => {
          if (text.trim().length < 2) {
            return of([]);
          }
          this.searching.set(true);
          return this.api.searchUbigeos(text).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((options) => {
        this.searching.set(false);
        this.options.set(options);
        this.flagged.set(0);
        this.updatePosition(options.length);
        this.isOpen.set(options.length > 0);
      });
  }

  writeValue(code: string | null): void {
    this.code = code || null;
    const initial = this.initial();
    if (initial && initial.code === this.code) {
      this.chosen = initial;
      this.text.set(ubigeoText(initial));
    } else if (!this.code) {
      this.chosen = null;
      this.text.set('');
    }
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouch = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected onWrite(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.text.set(text);
    // Mientras escribe no hay distrito elegido; si sale sin elegir, se restaura el anterior.
    if (this.code) {
      this.code = null;
      this.onChange(null);
    }
    this.search$.next(text);
  }

  protected onType(event: KeyboardEvent): void {
    const total = this.options().length;
    if (!this.isOpen() || total === 0) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.flagged.update((i) => (i + step + total) % total);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.choose(this.options()[this.flagged()]);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      this.isOpen.set(false);
    }
  }

  protected onExit(): void {
    this.isOpen.set(false);
    this.onTouch();
    if (!this.code && this.chosen) {
      this.code = this.chosen.code;
      this.text.set(ubigeoText(this.chosen));
      this.onChange(this.code);
    }
  }

  protected choose(ubigeo: Ubigeo): void {
    this.code = ubigeo.code;
    this.chosen = ubigeo;
    this.text.set(ubigeoText(ubigeo));
    this.isOpen.set(false);
    this.onChange(ubigeo.code);
    this.host.nativeElement.querySelector('input')?.focus();
  }

  /** Elige la dirección del desplegable sin dejar resultados ocultos detrás del pie de página. */
  private updatePosition(optionQuantity: number): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const windowHigh = globalThis.visualViewport?.height ?? globalThis.innerHeight;
    const downSpace = windowHigh - rect.bottom;
    const upSpace = rect.top;
    const listHigh = Math.min(272, optionQuantity * 54 + 10);

    this.opensUp.set(downSpace < listHigh && upSpace > downSpace);
  }
}
