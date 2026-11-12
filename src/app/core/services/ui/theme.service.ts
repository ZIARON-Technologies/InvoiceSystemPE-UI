import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

import { consultaMedia } from '../../utils/layout';
import { guardarPreferencia, leerPreferencia } from './storage';

export type ModoTema = 'claro' | 'oscuro' | 'auto';

const CLAVE = 'isp-tema';

/**
 * Modo claro, oscuro o automático (sigue al sistema operativo).
 * Aplica la clase `dark` en <html>; todos los colores salen de los tokens de styles.css.
 * index.html aplica la misma preferencia antes de que Angular cargue, para evitar el parpadeo.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly sistemaOscuro = consultaMedia('(prefers-color-scheme: dark)');
  private readonly sistemaEsOscuro = signal(this.sistemaOscuro.matches);

  readonly modo = signal<ModoTema>(this.leerModo());

  /** Tema que se ve realmente (resuelve "auto"). */
  readonly esOscuro = computed(() =>
    this.modo() === 'auto' ? this.sistemaEsOscuro() : this.modo() === 'oscuro',
  );

  constructor() {
    this.sistemaOscuro.addEventListener('change', (e) => this.sistemaEsOscuro.set(e.matches));
    effect(() => {
      this.document.documentElement.classList.toggle('dark', this.esOscuro());
      this.document.documentElement.style.colorScheme = this.esOscuro() ? 'dark' : 'light';
    });
  }

  cambiar(modo: ModoTema): void {
    this.modo.set(modo);
    guardarPreferencia(CLAVE, modo);
  }

  private leerModo(): ModoTema {
    const valor = leerPreferencia(CLAVE);
    return valor === 'claro' || valor === 'oscuro' ? valor : 'auto';
  }
}
