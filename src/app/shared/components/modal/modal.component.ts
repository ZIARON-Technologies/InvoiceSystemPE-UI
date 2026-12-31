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
      #dialog
      class="ui-modal"
      [class.is-lg]="width() === 'lg'"
      [class.is-sm]="width() === 'sm'"
      [attr.aria-labelledby]="idTitle"
      (close)="isOpen.set(false)"
    >
      <div class="ui-modal-head">
        <div class="min-w-0 flex-1">
          <h2 class="ui-modal-title" [id]="idTitle">{{ title() }}</h2>
          @if (subtitle()) {
            <p class="m-0 mt-1 text-[0.84rem] text-dim">{{ subtitle() }}</p>
          }
        </div>
        <button
          type="button"
          class="ui-icon-btn -mt-1 -mr-2"
          aria-label="Cerrar"
          (click)="close()"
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
  private static next = 1;

  readonly isOpen = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly width = input<'sm' | 'md' | 'lg'>('md');

  protected readonly idTitle = `modal-titulo-${ModalComponent.next++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.isOpen() && !dialog.open) {
        // jsdom (pruebas) no implementa showModal.
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      } else if (!this.isOpen() && dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    });
  }

  close(): void {
    this.isOpen.set(false);
  }
}
