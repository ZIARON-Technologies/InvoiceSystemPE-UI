import { rucValido } from './ruc';

describe('rucValido', () => {
  it('acepta RUC con dígito verificador correcto', () => {
    expect(rucValido('20131312955')).toBe(true);
    expect(rucValido('10123456781')).toBe(true);
  });

  it('rechaza dígito, prefijo o largo incorrectos', () => {
    expect(rucValido('20131312956')).toBe(false);
    expect(rucValido('30131312955')).toBe(false);
    expect(rucValido('2013131295')).toBe(false);
    expect(rucValido('')).toBe(false);
  });
});
