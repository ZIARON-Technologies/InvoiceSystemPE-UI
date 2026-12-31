import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { IconComponent } from '../icon/icon.component';

/** Situación de un paso del inicio: ya hecho, el que se está haciendo, dejado para después o por hacer. */
export type StepStatus = 'hecho' | 'current' | 'omitido' | 'pending';

/** Un paso del inicio con su texto. */
export interface StartStep {
  title: string;
  detail: string;
  status: StepStatus;
}

/** Textos de los pasos del inicio, en orden: cuenta, empresa, series y certificado. */
export const START_STEP_TEXTS = [
  { title: 'Tu cuenta', detail: 'Tus datos y el código que te enviamos al correo.' },
  { title: 'Tu empresa', detail: 'Escribe el RUC y completamos los datos desde SUNAT.' },
  { title: 'Series', detail: 'Las de tus facturas y boletas. Puedes hacerlo después.' },
  {
    title: 'Certificado digital',
    detail: 'Tu certificado y clave SOL para enviar a SUNAT. Puedes hacerlo después.',
  },
] as const;

/**
 * Lista numerada de los pasos para empezar, sobre el panel oscuro de las pantallas sin menú (crear cuenta y el
 * asistente de inicio): el paso actual resaltado, los hechos con check y los dejados para después marcados.
 * Estilos: styles.css, sección 6 (`.auth-aside-pasos`).
 */
@Component({
  selector: 'app-start-steps',
  imports: [IconComponent],
  template: `
    <ol class="auth-aside-pasos" aria-label="Pasos para empezar">
      @for (step of steps(); track step.title; let i = $index) {
        <li
          [class]="'is-' + step.status"
          [attr.aria-current]="step.status === 'current' ? 'step' : null"
        >
          <span class="auth-aside-numero" aria-hidden="true">
            @if (step.status === 'hecho') {
              <app-icon name="check" [size]="15" />
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span
            ><strong
              >{{ step.title }}
              @if (step.status === 'hecho') {
                <span class="sr-only">(hecho)</span>
              } @else if (step.status === 'omitido') {
                <small>Para después</small>
              }</strong
            >{{ step.detail }}</span
          >
        </li>
      }
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StartStepsComponent {
  readonly steps = input.required<readonly StartStep[]>();
}

/** Arma los pasos a partir del índice del actual (0 = cuenta) y de los que se dejaron para después. */
export function startSteps(
  current: number,
  skipped: readonly number[] = [],
  from = 0,
): StartStep[] {
  return START_STEP_TEXTS.slice(from).map((text, index) => {
    const i = index + from;
    const status: StepStatus = skipped.includes(i)
      ? 'omitido'
      : i < current
        ? 'hecho'
        : i === current
          ? 'current'
          : 'pending';
    return { ...text, status };
  });
}
