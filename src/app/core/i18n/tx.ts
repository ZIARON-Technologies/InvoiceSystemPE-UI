import { UI_TEXTS, UiTextKey } from './ui-texts';

/** Texts loaded from the API for the current language (`api/texts/{language}?area=ui`). */
let loaded: Readonly<Record<string, string>> = {};

/** Replaces the texts loaded from the API. Missing keys fall back to the es-PE defaults in `UI_TEXTS`. */
export function setUiTexts(texts: Readonly<Record<string, string>>): void {
  loaded = texts;
}

/**
 * Returns the text of a key in the current language, replacing `{name}` placeholders with `params`.
 * The defaults live in `UI_TEXTS` (es-PE); the database catalog can override and translate them.
 */
export function tx(key: UiTextKey, params?: Readonly<Record<string, unknown>>): string {
  const template = loaded[key] ?? UI_TEXTS[key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name] ?? '') : match,
  );
}
