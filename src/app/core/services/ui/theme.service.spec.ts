import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('aplica la clase dark en <html> y recuerda la elección', () => {
    const theme = TestBed.inject(ThemeService);

    theme.cambiar('oscuro');
    TestBed.tick();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('isp-tema')).toBe('oscuro');

    theme.cambiar('claro');
    TestBed.tick();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('sin preferencia guardada usa el modo automático', () => {
    expect(TestBed.inject(ThemeService).modo()).toBe('auto');
  });
});
