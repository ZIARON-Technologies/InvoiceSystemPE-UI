import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { IconComponent } from '../icon/icon.component';

/** Situación de un paso del inicio: ya hecho, el que se está haciendo, dejado para después o por hacer. */
export type EstadoPaso = 'hecho' | 'actual' | 'omitido' | 'pendiente';

/** Un paso del inicio con su texto. */
export interface PasoInicio {
  titulo: string;
  detalle: string;
  estado: EstadoPaso;
}

/** Textos de los pasos del inicio, en orden: cuenta, empresa, series y certificado. */
export const TEXTOS_PASOS_INICIO = [
  { titulo: 'Tu cuenta', detalle: 'Tus datos y el código que te enviamos al correo.' },
  { titulo: 'Tu empresa', detalle: 'Escribe el RUC y completamos los datos desde SUNAT.' },
  { titulo: 'Series', detalle: 'Las de tus facturas y boletas. Puedes hacerlo después.' },
  {
    titulo: 'Certificado digital',
    detalle: 'Tu certificado y clave SOL para enviar a SUNAT. Puedes hacerlo después.',
  },
] as const;

/**
 * Lista numerada de los pasos para empezar, sobre el panel oscuro de las pantallas sin menú (crear cuenta y el
 * asistente de inicio): el paso actual resaltado, los hechos con check y los dejados para después marcados.
 * Estilos: styles.css, sección 6 (`.auth-aside-pasos`).
 */
@Component({
  selector: 'app-pasos-inicio',
  imports: [IconComponent],
  template: `
    <ol class="auth-aside-pasos" aria-label="Pasos para empezar">
      @for (paso of pasos(); track paso.titulo; let i = $index) {
        <li
          [class]="'is-' + paso.estado"
          [attr.aria-current]="paso.estado === 'actual' ? 'step' : null"
        >
          <span class="auth-aside-numero" aria-hidden="true">
            @if (paso.estado === 'hecho') {
              <app-icon name="check" [size]="15" />
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span
            ><strong
              >{{ paso.titulo }}
              @if (paso.estado === 'hecho') {
                <span class="sr-only">(hecho)</span>
              } @else if (paso.estado === 'omitido') {
                <small>Para después</small>
              }</strong
            >{{ paso.detalle }}</span
          >
        </li>
      }
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasosInicioComponent {
  readonly pasos = input.required<readonly PasoInicio[]>();
}

/** Arma los pasos a partir del índice del actual (0 = cuenta) y de los que se dejaron para después. */
export function pasosInicio(
  actual: number,
  omitidos: readonly number[] = [],
  desde = 0,
): PasoInicio[] {
  return TEXTOS_PASOS_INICIO.slice(desde).map((texto, indice) => {
    const i = indice + desde;
    const estado: EstadoPaso = omitidos.includes(i)
      ? 'omitido'
      : i < actual
        ? 'hecho'
        : i === actual
          ? 'actual'
          : 'pendiente';
    return { ...texto, estado };
  });
}
