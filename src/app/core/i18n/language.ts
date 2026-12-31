import { readPreference, savePreference } from '../services/ui/storage';

/** Language used when nothing else is known. */
export const DEFAULT_LANGUAGE = 'es-PE';

const LANGUAGE_KEY = 'isp-language';

/**
 * Current interface language (BCP 47). It is the profile language once signed in; before that, the language
 * chosen on the sign-in screen or, the first time, the browser language (English if it is English, else es-PE).
 */
export function currentLanguage(): string {
  const saved = readPreference(LANGUAGE_KEY);
  if (saved) {
    return saved;
  }
  const browser = typeof navigator === 'undefined' ? '' : navigator.language;
  return browser.toLowerCase().startsWith('en') ? 'en-US' : DEFAULT_LANGUAGE;
}

/** Changes the interface language and reloads the page so every text is shown in the new language. */
export function switchLanguage(language: string): void {
  if (!language || language === currentLanguage()) {
    return;
  }
  savePreference(LANGUAGE_KEY, language);
  location.reload();
}

/** Aligns the interface with the profile language after signing in or restoring the session. */
export function syncLanguage(profileLanguage: string | null | undefined): void {
  if (profileLanguage && profileLanguage !== currentLanguage()) {
    switchLanguage(profileLanguage);
  }
}

/**
 * Locale for dates written with words (month names). Day-month order always follows the Peruvian format, so
 * English uses en-GB ("31 December 2026") instead of en-US.
 */
export function dateLocale(): string {
  return currentLanguage().startsWith('en') ? 'en-GB' : DEFAULT_LANGUAGE;
}
