import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { currentLanguage, switchLanguage } from '../../../core/i18n/language';
import { TxPipe } from '../../../core/i18n/tx.pipe';
import { LanguageOption, UiTextService } from '../../../core/i18n/ui-text.service';

/**
 * Language selector for the screens without a session (sign-in, sign-up, password recovery). The languages come
 * from the API; choosing one reloads the page in that language. Signed-in users change it in My profile.
 */
@Component({
  selector: 'app-language-select',
  imports: [TxPipe],
  template: `
    @if (languages().length > 1) {
      <select
        class="ui-select w-auto py-1 text-sm"
        [attr.aria-label]="'shared.language' | tx"
        [value]="current"
        (change)="choose($any($event.target).value)"
      >
        @for (l of languages(); track l.code) {
          <option [value]="l.code" [selected]="l.code === current">{{ l.name }}</option>
        }
      </select>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSelectComponent {
  private readonly texts = inject(UiTextService);

  /** Languages offered by the API. */
  protected readonly languages = signal<LanguageOption[]>([]);
  /** Current interface language. */
  protected readonly current = currentLanguage();

  constructor() {
    this.texts.languages().then(
      (languages) => this.languages.set(languages),
      () => this.languages.set([]),
    );
  }

  /** Switches the interface to the chosen language. */
  protected choose(language: string): void {
    switchLanguage(language);
  }
}
