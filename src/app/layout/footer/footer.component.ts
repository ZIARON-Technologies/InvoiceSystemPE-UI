import { ChangeDetectionStrategy, Component } from '@angular/core';

import { APP_NAME } from '../../core/config/app.constants';
import { environment } from '../../../environments/environment';

import { TxPipe } from '../../core/i18n/tx.pipe';
/**
 * Footer: producto y versión a la izquierda; la firma de ZIARON a la derecha (la única mención de la
 * empresa en el producto). El ambiente de SUNAT (beta o producción) es de cada empresa: se ve en sus
 * datos, no aquí. Estilos: styles.css, sección 4.8.
 */
@Component({
  selector: 'app-footer',
  imports: [TxPipe],
  template: `
    <span
      >© {{ year }} <strong>{{ name }}</strong> · v{{ version }}</span
    >
    <span class="app-footer-signature">
      {{ 'layout.developed' | tx }}
      <span class="app-ziaron-signature">ZIARON Technologies</span>
    </span>
  `,
  host: { class: 'app-footer' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {
  protected readonly name = APP_NAME;
  protected readonly year = new Date().getFullYear();
  protected readonly version = environment.appVersion;
}
