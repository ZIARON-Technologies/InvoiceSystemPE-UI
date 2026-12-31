import { Pipe, PipeTransform } from '@angular/core';

import { tx } from './tx';
import { UiTextKey } from './ui-texts';

/**
 * Shows a catalog text: `{{ 'common.save' | tx }}` or `{{ 'common.pageNumber' | tx: { pageNumber: 2 } }}`.
 * Pure: the language only changes with a page reload, so the result never changes while the page is open.
 */
@Pipe({ name: 'tx' })
export class TxPipe implements PipeTransform {
  /** Returns the text of `key` in the current language with its placeholders replaced. */
  transform(key: UiTextKey, params?: Readonly<Record<string, unknown>>): string {
    return tx(key, params);
  }
}
