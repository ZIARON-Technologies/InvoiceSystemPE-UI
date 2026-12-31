import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  model,
  viewChild,
} from '@angular/core';

import { IconComponent } from '../icon/icon.component';

/**
 * Ventana modal sobre `<dialog>` nativo: atrapa el foco, se cierra con Escape y oscurece el fondo.
 * No se cierra al hacer clic fuera, para no perder lo escrito en un formulario.
 *
 *   <app-modal [(abierto)]="editando" titulo="Nuevo cliente">
 *     …contenido…
 *     <ng-container pie>…botones…</ng-container>
 *   </app-modal>
 *
 * Estilos: styles.css (.ui-modal). En celular sube desde abajo, a lo ancho.
 */
@Component({
  selector: 'app-modal',
  imports: [IconComponent],
  template: `
    <dialog
      #dialogo
      class="ui-modal"
      [class.is-lg]="ancho() === 'lg'"
      [class.is-sm]="ancho() === 'sm'"
      [attr.aria-labelledby]="idTitulo"
      (close)="abierto.set(false)"
    >
      <div class="ui-modal-head">
        <div class="min-w-0 flex-1">
          <h2 class="ui-modal-title" [id]="idTitulo">{{ titulo() }}</h2>
          @if (subtitulo()) {
            <p class="m-0 mt-1 text-[0.84rem] text-dim">{{ subtitulo() }}</p>
          }
        </div>
        <button
          type="button"
          class="ui-icon-btn -mt-1 -mr-2"
          aria-label="Cerrar"
          (click)="cerrar()"
        >
          <app-icon name="x" [size]="18" />
        </button>
      </div>
      <div class="ui-modal-body ui-scroll"><ng-content /></div>
      <div class="ui-modal-foot ui-acciones"><ng-content select="[pie]" /></div>
    </dialog>
  `,
  host: { class: 'contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent {
  private static siguiente = 1;

  readonly abierto = model(false);
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>();
  readonly ancho = input<'sm' | 'md' | 'lg'>('md');

  protected readonly idTitulo = `modal-titulo-${ModalComponent.siguiente++}`;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    effect(() => {
      const dialogo = this.dialogo().nativeElement;
      if (this.abierto() && !dialogo.open) {
        // jsdom (pruebas) no implementa showModal.
        if (typeof dialogo.showModal === 'function') {
          dialogo.showModal();
        } else {
          dialogo.setAttribute('open', '');
        }
      } else if (!this.abierto() && dialogo.open) {
        if (typeof dialogo.close === 'function') {
          dialogo.close();
        } else {
          dialogo.removeAttribute('open');
        }
      }
    });
  }

  cerrar(): void {
    this.abierto.set(false);
  }
}
