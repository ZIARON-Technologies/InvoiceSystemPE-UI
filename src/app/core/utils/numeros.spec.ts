import { FormControl } from '@angular/forms';

import { formatearNumero, leerNumero, mayorACero } from './numeros';

describe('números escritos por el usuario', () => {
  it('lee punto o coma decimal y separadores de miles', () => {
    expect(leerNumero('20')).toBe(20);
    expect(leerNumero('20,5')).toBe(20.5);
    expect(leerNumero('1,250.50')).toBe(1250.5);
    expect(leerNumero('')).toBe(0);
    expect(leerNumero('abc')).toBeNull();
  });

  it('formatea con dos decimales al salir del campo', () => {
    expect(formatearNumero('20')).toBe('20.00');
    expect(formatearNumero('15,5')).toBe('15.50');
    expect(formatearNumero('x')).toBe('x');
    // No redondea: 0.125 kg sigue siendo 0.125.
    expect(formatearNumero('0.125')).toBe('0.125');
  });

  it('exige un número mayor que cero', () => {
    expect(mayorACero(new FormControl('0.00'))).toEqual({ min: true });
    expect(mayorACero(new FormControl('2'))).toBeNull();
    expect(mayorACero(new FormControl('dos'))).toEqual({ numero: true });
  });
});
