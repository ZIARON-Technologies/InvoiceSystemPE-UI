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

import { Ubigeo } from '../../../core/models/empresa.model';
import { EmpresasApi } from '../../../core/services/api/empresas.api';
import { IconComponent } from '../icon/icon.component';

/** "MIRAFLORES · LIMA, LIMA" */
export function textoUbigeo(u: Ubigeo): string {
  return `${u.distrito} · ${u.provincia}, ${u.departamento}`;
}

/**
 * Campo para elegir un distrito escribiendo su nombre ("mira…" → Miraflores, Lima). El valor del
 * formulario es el código de ubigeo (6 dígitos). Teclado: ↑ ↓ Enter Escape.
 *
 *   <app-ubigeo-select formControlName="ubigeo" [inicial]="empresa.ubigeo…" inputId="ubigeo" />
 */
@Component({
  selector: 'app-ubigeo-select',
  imports: [IconComponent],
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
        [name]="buscando() ? 'loader-circle' : 'map-pin'"
        [size]="18"
        [class.ui-spin]="buscando()"
      />
      <input
        class="ui-input"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        placeholder="Escribe el distrito. Ejemplo: Miraflores"
        [id]="inputId()"
        [class.is-invalid]="invalido()"
        [attr.aria-invalid]="invalido()"
        [attr.aria-expanded]="abierto()"
        [attr.aria-controls]="inputId() + '-lista'"
        [disabled]="deshabilitado()"
        [value]="texto()"
        (input)="alEscribir($event)"
        (keydown)="alTeclear($event)"
        (blur)="alSalir()"
      />
      @if (abierto() && opciones().length > 0) {
        <ul
          class="ui-suggest ui-scroll"
          [class.ui-suggest-up]="abreArriba()"
          role="listbox"
          [id]="inputId() + '-lista'"
        >
          @for (opcion of opciones(); track opcion.codigo; let i = $index) {
            <li
              role="option"
              [class.is-senalada]="i === senalada()"
              [attr.aria-selected]="i === senalada()"
              (mouseenter)="senalada.set(i)"
              (mousedown)="$event.preventDefault(); elegir(opcion)"
            >
              <span class="font-semibold">{{ opcion.distrito }}</span>
              <small>{{ opcion.provincia }}, {{ opcion.departamento }} · {{ opcion.codigo }}</small>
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
  private readonly api = inject(EmpresasApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly inputId = input('ubigeo');
  /** Ubigeo ya guardado (al editar), para mostrar su nombre. */
  readonly inicial = input<Ubigeo | null>(null);
  readonly invalido = input(false);

  protected readonly texto = signal('');
  protected readonly opciones = signal<Ubigeo[]>([]);
  protected readonly abierto = signal(false);
  protected readonly buscando = signal(false);
  protected readonly senalada = signal(0);
  protected readonly deshabilitado = signal(false);
  /** Abre sobre el campo cuando el pie de la ventana no deja espacio para las sugerencias. */
  protected readonly abreArriba = signal(false);

  private codigo: string | null = null;
  private elegido: Ubigeo | null = null;
  private alCambiar: (valor: string | null) => void = () => undefined;
  private alTocar: () => void = () => undefined;
  private readonly busqueda$ = new Subject<string>();

  constructor() {
    // El nombre del ubigeo guardado puede llegar después del valor (al cargar una empresa).
    effect(() => {
      const inicial = this.inicial();
      if (inicial && inicial.codigo === this.codigo) {
        this.elegido = inicial;
        this.texto.set(textoUbigeo(inicial));
      }
    });

    this.busqueda$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((texto) => {
          if (texto.trim().length < 2) {
            return of([]);
          }
          this.buscando.set(true);
          return this.api.buscarUbigeos(texto).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((opciones) => {
        this.buscando.set(false);
        this.opciones.set(opciones);
        this.senalada.set(0);
        this.actualizarPosicion(opciones.length);
        this.abierto.set(opciones.length > 0);
      });
  }

  writeValue(codigo: string | null): void {
    this.codigo = codigo || null;
    const inicial = this.inicial();
    if (inicial && inicial.codigo === this.codigo) {
      this.elegido = inicial;
      this.texto.set(textoUbigeo(inicial));
    } else if (!this.codigo) {
      this.elegido = null;
      this.texto.set('');
    }
  }

  registerOnChange(fn: (valor: string | null) => void): void {
    this.alCambiar = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.alTocar = fn;
  }

  setDisabledState(deshabilitado: boolean): void {
    this.deshabilitado.set(deshabilitado);
  }

  protected alEscribir(event: Event): void {
    const texto = (event.target as HTMLInputElement).value;
    this.texto.set(texto);
    // Mientras escribe no hay distrito elegido; si sale sin elegir, se restaura el anterior.
    if (this.codigo) {
      this.codigo = null;
      this.alCambiar(null);
    }
    this.busqueda$.next(texto);
  }

  protected alTeclear(event: KeyboardEvent): void {
    const total = this.opciones().length;
    if (!this.abierto() || total === 0) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const paso = event.key === 'ArrowDown' ? 1 : -1;
      this.senalada.update((i) => (i + paso + total) % total);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.elegir(this.opciones()[this.senalada()]);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      this.abierto.set(false);
    }
  }

  protected alSalir(): void {
    this.abierto.set(false);
    this.alTocar();
    if (!this.codigo && this.elegido) {
      this.codigo = this.elegido.codigo;
      this.texto.set(textoUbigeo(this.elegido));
      this.alCambiar(this.codigo);
    }
  }

  protected elegir(ubigeo: Ubigeo): void {
    this.codigo = ubigeo.codigo;
    this.elegido = ubigeo;
    this.texto.set(textoUbigeo(ubigeo));
    this.abierto.set(false);
    this.alCambiar(ubigeo.codigo);
    this.host.nativeElement.querySelector('input')?.focus();
  }

  /** Elige la dirección del desplegable sin dejar resultados ocultos detrás del pie de página. */
  private actualizarPosicion(cantidadOpciones: number): void {
    const rectangulo = this.host.nativeElement.getBoundingClientRect();
    const altoVentana = globalThis.visualViewport?.height ?? globalThis.innerHeight;
    const espacioAbajo = altoVentana - rectangulo.bottom;
    const espacioArriba = rectangulo.top;
    const altoLista = Math.min(272, cantidadOpciones * 54 + 10);

    this.abreArriba.set(espacioAbajo < altoLista && espacioArriba > espacioAbajo);
  }
}
