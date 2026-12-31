import { FormControl } from '@angular/forms';

import { formatNumber, readNumber, zeroAGreater } from './numbers';

describe('numbers typed by the user', () => {
  it('reads a decimal point or comma and thousands separators', () => {
    expect(readNumber('20')).toBe(20);
    expect(readNumber('20,5')).toBe(20.5);
    expect(readNumber('1,250.50')).toBe(1250.5);
    expect(readNumber('')).toBe(0);
    expect(readNumber('abc')).toBeNull();
  });

  it('formats with two decimals when leaving the field', () => {
    expect(formatNumber('20')).toBe('20.00');
    expect(formatNumber('15,5')).toBe('15.50');
    expect(formatNumber('x')).toBe('x');
    // No redondea: 0.125 kg sigue siendo 0.125.
    expect(formatNumber('0.125')).toBe('0.125');
  });

  it('requires a number greater than zero', () => {
    expect(zeroAGreater(new FormControl('0.00'))).toEqual({ min: true });
    expect(zeroAGreater(new FormControl('2'))).toBeNull();
    expect(zeroAGreater(new FormControl('two'))).toEqual({ number: true });
  });
});
