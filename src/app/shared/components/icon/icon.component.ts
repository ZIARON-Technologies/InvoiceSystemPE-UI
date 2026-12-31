import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { ICONS, IconName } from './icons';

/**
 * Icono SVG de Lucide: `<app-icon name="house" />`.
 * Toma el color del texto (`currentColor`) y el tamaño de `size` (px).
 * Los iconos disponibles están en `icons.ts` (se generan con `tools/generate-icons.mjs`).
 */
@Component({
  selector: 'app-icon',
  template: `<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    [attr.width]="size()"
    [attr.height]="size()"
    [attr.stroke-width]="strokeWidth()"
    aria-hidden="true"
    focusable="false"
    [innerHTML]="svg()"
  ></svg>`,
  host: { class: 'app-icon' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly name = input.required<IconName>();
  readonly size = input(18);
  readonly strokeWidth = input(1.9);

  /** El contenido viene de una constante propia (icons.ts), no de datos del usuario. */
  protected readonly svg = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(ICONS[this.name()] ?? ''),
  );
}
