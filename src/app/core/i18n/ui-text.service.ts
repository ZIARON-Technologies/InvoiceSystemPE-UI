import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { API } from '../config/api.config';
import { currentLanguage } from './language';
import { setUiTexts } from './tx';

/** Text catalog returned by `GET api/texts/{language}?area=ui`. */
export interface TextCollection {
  language: string;
  version: string;
  texts: Readonly<Record<string, string>>;
}

/** Language offered by the API (`GET api/languages`). */
export interface LanguageOption {
  code: string;
  name: string;
  isDefault: boolean;
}

/** Loads the interface texts of the current language before the application starts. */
@Injectable({ providedIn: 'root' })
export class UiTextService {
  private readonly http = inject(HttpClient);

  /** Loads the `ui` texts; if the API does not answer, the es-PE defaults of `UI_TEXTS` are used. */
  async load(): Promise<void> {
    const language = currentLanguage();
    document.documentElement.lang = language;
    try {
      const collection = await firstValueFrom(
        this.http.get<TextCollection>(`${API.texts}/${language}`, { params: { area: 'ui' } }),
      );
      const texts: Record<string, string> = {};
      for (const [key, value] of Object.entries(collection.texts ?? {})) {
        texts[key.startsWith('ui.') ? key.slice(3) : key] = value;
      }
      setUiTexts(texts);
    } catch {
      // Without the catalog the interface still works with the es-PE defaults.
    }
  }

  /** Languages the user can choose. */
  languages(): Promise<LanguageOption[]> {
    return firstValueFrom(this.http.get<LanguageOption[]>(API.languages));
  }
}
