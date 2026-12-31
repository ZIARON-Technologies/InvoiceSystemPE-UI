import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { IconComponent } from '../icon/icon.component';

import { TxPipe } from '../../../core/i18n/tx.pipe';
import { tx } from '../../../core/i18n/tx';
/** Situación de un paso del inicio: ya hecho, el que se está haciendo, dejado para después o por hacer. */
export type StepStatus = 'done' | 'current' | 'skipped' | 'pending';

/** Un paso del inicio con su texto. */
export interface StartStep {
  title: string;
  detail: string;
  status: StepStatus;
}

/** Textos de los pasos del inicio, en orden: cuenta, empresa, series y certificado. */
export const START_STEP_TEXTS = [
  { get title() { return tx('shared.account'); }, get detail() { return tx('shared.detailsCodeWeSentEmail'); } },
  { get title() { return tx('shared.company'); }, get detail() { return tx('shared.enterRucWeFillDetails'); } },
  { get title() { return tx('common.series2'); }, get detail() { return tx('shared.onesInvoicesReceiptsCanDo'); } },
  {
    get title() { return tx('common.digitalCertificate'); },
    get detail() { return tx('shared.certificateSolPasswordSendSunat'); },
  },
] as const;

/**
 * Lista numerada de los pasos para empezar, sobre el panel oscuro de las pantallas sin menú (crear cuenta y el
 * asistente de inicio): el paso actual resaltado, los hechos con check y los dejados para después marcados.
 * Estilos: styles.css, sección 6 (`.auth-aside-steps`).
 */
@Component({
  selector: 'app-start-steps',
  imports: [TxPipe, IconComponent],
  template: `
    <ol class="auth-aside-steps" [attr.aria-label]="'shared.stepsGetStarted' | tx">
      @for (step of steps(); track step.title; let i = $index) {
        <li
          [class]="'is-' + step.status"
          [attr.aria-current]="step.status === 'current' ? 'step' : null"
        >
          <span class="auth-aside-number" aria-hidden="true">
            @if (step.status === 'done') {
              <app-icon name="check" [size]="15" />
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span
            ><strong
              >{{ step.title }}
              @if (step.status === 'done') {
                <span class="sr-only">{{ 'shared.done' | tx }}</span>
              } @else if (step.status === 'skipped') {
                <small>{{ 'shared.later' | tx }}</small>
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
      ? 'skipped'
      : i < current
        ? 'done'
        : i === current
          ? 'current'
          : 'pending';
    return { ...text, status };
  });
}
