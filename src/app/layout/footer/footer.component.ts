import { ChangeDetectionStrategy, Component } from '@angular/core';

import { APP_NOMBRE } from '../../core/config/app.constants';
import { environment } from '../../../environments/environment';

/**
 * Footer: producto, versión y ambiente de SUNAT a la izquierda; la firma de ZIARON a la derecha
 * (la única mención de la empresa en el producto). Estilos: styles.css, sección 4.8.
 */
@Component({
  selector: 'app-footer',
  template: `
    <span
      >© {{ anio }} <strong>{{ nombre }}</strong> · v{{ version }}</span
    >
    <span class="ui-env" [class.is-produccion]="esProduccion">
      {{ esProduccion ? 'PRODUCCIÓN' : 'BETA · PRUEBAS SUNAT' }}
    </span>
    <span class="app-footer-firma">
      Desarrollado por
      <span class="app-firma-ziaron">ZIARON Technologies</span>
    </span>
  `,
  host: { class: 'app-footer' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {
  protected readonly nombre = APP_NOMBRE;
  protected readonly anio = new Date().getFullYear();
  protected readonly version = environment.appVersion;
  protected readonly esProduccion = environment.ambienteSunat === 'PRODUCCION';
}
