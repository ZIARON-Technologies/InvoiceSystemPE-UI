import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('applies the dark class on <html> and remembers the choice', () => {
    const theme = TestBed.inject(ThemeService);

    theme.change('dark');
    TestBed.tick();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('isp-theme')).toBe('dark');

    theme.change('light');
    TestBed.tick();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('without a saved preference uses the automatic mode', () => {
    expect(TestBed.inject(ThemeService).mode()).toBe('auto');
  });
});
