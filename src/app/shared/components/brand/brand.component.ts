import { ChangeDetectionStrategy, Component } from '@angular/core';

import { APP_BAJADA } from '../../../core/config/app.constants';
import { IconComponent } from '../icon/icon.component';

/**
 * Marca del producto: recuadro con icono + "InvoiceSystem" + "Facturación electrónica".
 * Solo tipografía (Space Grotesk y JetBrains Mono); no lleva el logo de ZIARON.
 * Se pone como atributo: `<a appBrand routerLink="/inicio">` o `<div appBrand>`.
 * Estilos: styles.css, sección 4.2.
 */
@Component({
  // Se aplica como atributo para conservar el elemento anfitrión (<a> o <div>) y su semántica.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '[appBrand]',
  imports: [IconComponent],
  template: `
    <span class="app-brand-mark" aria-hidden="true">
      <app-icon name="receipt-text" [size]="19" [strokeWidth]="2.1" />
    </span>
    <span class="app-brand-text">
      <span class="app-brand-name">Invoice<em>System</em></span>
      <span class="app-brand-tagline">{{ bajada }}</span>
    </span>
  `,
  host: { class: 'app-brand' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandComponent {
  protected readonly bajada = APP_BAJADA;
}
