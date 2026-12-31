import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

import { mediaQuery } from '../../utils/layout';
import { savePreference, readPreference } from './storage';

export type ThemeMode = 'claro' | 'oscuro' | 'auto';

const PASSWORD = 'isp-tema';

/**
 * Modo claro, oscuro o automático (sigue al sistema operativo).
 * Aplica la clase `dark` en <html>; todos los colores salen de los tokens de styles.css.
 * index.html aplica la misma preferencia antes de que Angular cargue, para evitar el parpadeo.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly darkSystem = mediaQuery('(prefers-color-scheme: dark)');
  private readonly darkIsSystem = signal(this.darkSystem.matches);

  readonly mode = signal<ThemeMode>(this.readMode());

  /** Tema que se ve realmente (resuelve "auto"). */
  readonly isDark = computed(() =>
    this.mode() === 'auto' ? this.darkIsSystem() : this.mode() === 'oscuro',
  );

  constructor() {
    this.darkSystem.addEventListener('change', (e) => this.darkIsSystem.set(e.matches));
    effect(() => {
      this.document.documentElement.classList.toggle('dark', this.isDark());
      this.document.documentElement.style.colorScheme = this.isDark() ? 'dark' : 'light';
    });
  }

  change(mode: ThemeMode): void {
    this.mode.set(mode);
    savePreference(PASSWORD, mode);
  }

  private readMode(): ThemeMode {
    const value = readPreference(PASSWORD);
    return value === 'claro' || value === 'oscuro' ? value : 'auto';
  }
}
